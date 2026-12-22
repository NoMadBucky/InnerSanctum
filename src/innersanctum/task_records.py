"""The small Task projection shared by the two independent OKF adapters.

Only standard-library imports here: the Work publisher runs in its own Python.
"""

from datetime import date, datetime, time
import hashlib
import os
from pathlib import Path
import re
import stat


OWNER = "2627252"
PROJECT_TAG = "inner-sanctum:project:"
PROJECT = re.compile(r"[a-z0-9-]{1,64}")
PATH = re.compile(r"Events/tasks/(?:[0-9]{4}-[0-9]{2}/(?:completed/)?)?([1-9][0-9]{6})\.md")


class Stale(Exception):
    """The original selection no longer describes the stored task."""


def paths(root):
    folder = root / "Events/tasks"
    if folder.resolve(strict=True) != folder or not folder.is_dir():
        raise ValueError("Invalid task folder.")
    seen = set()

    def fail(error):
        raise error

    for parent, dirs, files in os.walk(folder, onerror=fail):
        dirs[:] = [name for name in dirs if not name.startswith(".")]
        for name in dirs:
            if (Path(parent) / name).is_symlink():
                raise ValueError("Unexpected task directory link.")
        for name in files:
            if name.startswith(".") or name in {"index.md", "log.md", "AGENTS.md"} or not name.endswith(".md"):
                continue
            target = Path(parent) / name
            path = target.relative_to(root).as_posix()
            match = PATH.fullmatch(path)
            info = target.lstat()
            if (not match or match[1] in seen or not stat.S_ISREG(info.st_mode)
                    or info.st_nlink != 1 or info.st_size > 1024 * 1024 or len(seen) >= 10000):
                raise ValueError("Ambiguous or unsafe Task record.")
            seen.add(match[1])
            yield path


def deadline(value):
    """Keep calendar dates floating; use end of day on the Mac for ordering."""
    if not value:
        return "", None
    text = value.isoformat() if isinstance(value, date) else str(value)
    if len(text) == 10:
        day = date.fromisoformat(text)
        return day.isoformat(), int(datetime.combine(day, time.max).timestamp() * 1000)
    stamp = datetime.fromisoformat(text)
    return stamp.isoformat(), int(stamp.timestamp() * 1000)


def summary(path, raw, fields, *, work):
    identity = PATH.fullmatch(path)[1]
    title = fields.get("title")
    status = fields.get("task_status", "Pending")
    if (fields.get("id") != "bho:" + identity or fields.get("type") != "Task"
            or not isinstance(title, str) or not title.strip() or not isinstance(status, str)):
        raise ValueError("Invalid task.")
    tags = [t.removeprefix(PROJECT_TAG) for t in fields.get("tags") or []
            if isinstance(t, str) and t.startswith(PROJECT_TAG)]
    if len(tags) > 1 or tags and (work or not PROJECT.fullmatch(tags[0]) or tags[0] == "bho"):
        raise ValueError("Conflicting project assignment.")
    people = fields.get("assignees") or []
    if not isinstance(people, list):
        people = [people]
    mine = any(str(ref) in {OWNER, "bho:" + OWNER, f"/People/{OWNER}.md", f"okf://BHO/People/{OWNER}.md"}
               for ref in people)
    due, order = deadline(fields.get("due"))
    return {"id": ("work:" if work else "personal:") + identity, "title": title,
            "project": "bho" if work else next(iter(tags), ""), "due": due, "order": order,
            "assignment": "mine" if mine else "others" if people else "none", "status": status,
            "revision": hashlib.sha256(raw).hexdigest(), "archived": "/completed/" in path}


def draft(request, *, work, previous=""):
    title, project, due, text = (request[key] for key in ("title", "project", "due", "text"))
    if (not all(isinstance(v, str) for v in (title, project, due, text))
            or not title.strip() or len(title) > 500 or not title.isprintable()
            or len(text.encode()) > 40000 or "\x00" in text or "\r" in text
            or (project and not PROJECT.fullmatch(project)) or (project == "bho") != work):
        raise ValueError("Invalid task fields.")
    if due:
        if not re.fullmatch(r"\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d)?)?", due):
            raise ValueError("Invalid due date.")
        if "T" in due:
            value = datetime.fromisoformat(due)
            if "T" in previous:
                value = value.replace(tzinfo=datetime.fromisoformat(previous).tzinfo)
            # Native Work form times are wall times. The Personal schema
            # requires an offset and seconds for a timestamp.
            if not work and value.tzinfo is None:
                value = value.astimezone()
            due = value.isoformat()
        else:
            date.fromisoformat(due)
    return title.strip(), project, due, text


def change_status(fields, action):
    done = action == "complete"
    if done == (fields.get("task_status") in {"Completed", "Failed"}):
        raise Stale()
    fields["task_status"] = "Completed" if done else "Pending"
    if done:
        fields["completed"] = datetime.now().astimezone().isoformat(timespec="seconds")
    else:
        fields.pop("completed", None)


def run(root, request, adapter, *, work):
    """Never accept a file path, publisher, identity or routing override."""
    action = request["action"]
    if action not in {"list", "detail", "create", "edit", "complete", "reopen", "delete"}:
        raise ValueError("Invalid task action.")
    found = {}
    for path in paths(root):
        key = ("work:" if work else "personal:") + Path(path).stem
        found[key] = path
    if action == "list":
        return {"items": [adapter.read(path)[0] for path in found.values()]}
    if action == "create":
        original_due = ""
        path = adapter.create(request)
        if not PATH.fullmatch(path):
            raise ValueError("Unexpected publication path.")
        item = adapter.read(path)[0]
        if item["id"] in found or item["status"] != "Pending":
            raise ValueError("Could not confirm new task.")
    else:
        path = found.get(request["id"])
        if not path:
            raise Stale()
        item, fields, text = adapter.read(path)
        original_due = item["due"]
        if request["revision"] != item["revision"]:
            raise Stale()
        if action == "detail":
            return {"text": text, "description": str(fields.get("description") or "")}
        if item["archived"]:
            raise ValueError("Archived tasks are read-only.")
        if action == "delete" and request.get("confirm") != item["id"]:
            raise ValueError("Confirm the selected task.")
        adapter.change(path, item, fields, text, request)
        if action == "delete":
            if os.path.lexists(root / path):
                raise ValueError("Could not confirm removal.")
            return {"deleted": item["id"]}
        updated = adapter.read(path)[0]
        if updated["id"] != item["id"] or updated["revision"] == item["revision"]:
            raise ValueError("Could not confirm edit.")
        item = updated
    if action in {"create", "edit"}:
        title, project, due, _ = draft(request, work=work, previous=original_due)
        if item["project"] != project or item["title"] != title or item["due"] != due:
            raise ValueError("Could not confirm task fields.")
    elif item["status"] != ("Completed" if action == "complete" else "Pending"):
        raise ValueError("Could not confirm task status.")
    return {"saved": item["id"]}
