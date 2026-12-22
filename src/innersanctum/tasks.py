"""Personal task actions through the adopted concept writer."""

from datetime import datetime
import io
import json
import re

from ruamel.yaml import YAML

from . import concept, task_records as records, writer
from .schema import Refused, document, same, split_document


ROUTE = """[types.Task]
schema = "Events/tasks/index.md"
directory = "Events/tasks"
"""


class Personal:
    def __init__(self, root, successor, actor):
        self.root, self.successor, self.actor = root, successor, actor

    def read(self, path):
        raw = writer.read_file(writer.safe_target(self.root, path))
        fields, body, _ = document(raw.decode())
        return records.summary(path, raw, fields, work=False), fields, body.replace("\r\n", "\n")

    def create(self, request):
        title, project, due, notes = records.draft(request, work=False)
        fields = {"type": "Task", "title": title, "task_status": "Pending",
                  "created": datetime.now().astimezone().isoformat(timespec="seconds"), "tags": ["Personal"]}
        if due:
            fields["due"] = due
        if project:
            fields["tags"].append(records.PROJECT_TAG + project)
        head = "".join(f"{name}: {json.dumps(value, ensure_ascii=False)}\n" for name, value in fields.items())
        source = f"---\n{head}---\n\n# {title}\n"
        if notes.strip():
            source += f"\n{notes.strip()}\n"
        result = writer.create(self.root, ROUTE, source.encode(), self.actor, successor=self.successor,
                               request_id=request["requestId"])
        return result["path"]

    def change(self, path, item, fields, text, request):
        replacement = None
        if request["action"] != "delete":
            original = concept.read(self.root, path, successor=self.successor)
            if original["revision"] != item["revision"]:
                raise records.Stale()
            source = original["markdown"]
            head, _, _ = split_document(source)
            _, newline = writer.lines_for(source)
            yaml = YAML()
            yaml.preserve_quotes = True
            data = yaml.load(head)
            if request["action"] == "edit":
                title, project, due, text = records.draft(request, work=False, previous=item["due"])
                data["title"] = title
                if project != item["project"]:
                    tags = [t for t in data.get("tags") or [] if not t.startswith(records.PROJECT_TAG)]
                    if project:
                        tags.append(records.PROJECT_TAG + project)
                    data["tags"] = tags
                if due:
                    if due != item["due"]:
                        data["due"] = due
                else:
                    data.pop("due", None)
                text = re.sub(r"\A(\n*)# " + re.escape(item["title"]) + r"(?=\n|$)",
                              lambda m: m[1] + "# " + title, text, count=1)
                changed = {"title", "tags", "due"}
            else:
                records.change_status(data, request["action"])
                changed = {"task_status", "completed"}
            stream = io.StringIO()
            yaml.dump(data, stream)
            after = ("---\n" + stream.getvalue() + "---\n" + text).replace("\n", newline)
            updated, _, _ = document(after)
            if not same({k: v for k, v in fields.items() if k not in changed},
                        {k: v for k, v in updated.items() if k not in changed}):
                raise Refused("The task contains metadata that cannot be preserved.")
            replacement = after.encode()
        concept.change(self.root, path, item["revision"], self.actor, replacement=replacement,
                       successor=self.successor, request_id=request["requestId"])


def handle(root, successor, actor, raw):
    writer.check_authority(root, successor)
    writer.require_idle(root)
    try:
        request = json.loads(raw)
        if request["action"] not in {"list", "detail"} and (not actor or not request["requestId"]):
            raise Refused("Task changes require an actor and a request ID.")
        result = records.run(root, request, Personal(root, successor, actor), work=False)
    except records.Stale:
        return {"conflict": True}
    except (KeyError, TypeError, ValueError, RecursionError):
        raise Refused("Invalid task request or task record.") from None
    writer.require_idle(root)
    return result
