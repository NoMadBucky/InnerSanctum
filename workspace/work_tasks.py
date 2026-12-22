"""Work-only bridge to the registered owner's native event publisher.

Run with the website's isolated interpreter. Never import the web app, start a
service, provision an account or switch destinations on a permission failure.
"""

import json
import os
from pathlib import Path
import sys


CHECKOUT = Path(__file__).resolve().parents[1]
BHO = CHECKOUT.parent / "BHO"
USER = "barry-j-blonien"
sys.path[:0] = [str(CHECKOUT / "src"), str(BHO / "website"), str(BHO / "Tools"), str(BHO)]

from innersanctum import task_records as records


class Work:
    def __init__(self, root):
        from event_edit import Editing

        self.editor = Editing(USER, root)
        self.store = self.authorize()
        if self.store.root != root or self.store.owner is not None:
            raise ValueError("Unexpected workspace.")

    def authorize(self):
        editor = self.editor
        principal = editor.registry.principal(records.OWNER)
        if editor.context.person != records.OWNER or principal["actor"] != "human:" + USER:
            raise ValueError("Wrong principal.")
        return editor.broker.authorize(editor.context, "BHO", "read")

    def read(self, path):
        from clerk_records import metadata
        from event_edit import _body

        raw = self.editor.writer.current(self.store, path)
        if raw is None:
            raise records.Stale()
        fields = metadata(raw.decode())
        if (not self.editor.valid_record(self.store, path, fields)
                or str(fields.get("scope", "")).lower() == "personal"):
            raise ValueError("Not a firm task.")
        return records.summary(path, raw, fields, work=True), fields, _body(raw).replace("\r\n", "\n")

    def create(self, request):
        from event_creation import create_event

        title, _, due, text = records.draft(request, work=True)
        values = {"destination": "Work", "event_type": "Task", "title": title, "due": due,
                  "notes": text, "assignees": ["bho:" + records.OWNER] if request.get("mine") is True else []}
        return create_event(USER, values, firm_root=self.store.root)

    def change(self, path, item, fields, text, request):
        editor = self.editor
        expected = item["revision"]
        if request["action"] == "delete":
            # Native deletion also checks inbound references from Personal.
            # Do not let a stale registration select the retired store.
            if self.store.root == BHO / "OKF":
                personal = editor.registry.workspace("Personal/" + records.OWNER)
                if not personal.personal_managed or personal.root != CHECKOUT / "OKF":
                    raise ValueError("Unexpected reference source.")
            editor.delete(path, expected)
        elif request["action"] == "edit":
            title, _, due, text = records.draft(request, work=True, previous=item["due"])
            values = editor.values(path)
            if values["expected"] != expected or values["destination"] != "Work" or values["event_type"] != "Task":
                raise records.Stale()
            # Keep native matter links, people and the offset on an existing
            # timestamp. The form expects only the entered wall time.
            values.update(title=title, due=due[:19], notes=text)
            editor.save(path, expected, values)
        else:
            import xref

            store, route, current, actual = editor.read(path)
            if store != self.store or actual != expected or current["type"] != "Task":
                raise records.Stale()
            records.change_status(current, request["action"])
            editor.publish_edit(path, store, route, current, expected, text.removesuffix("\n"),
                                xref.build_index(store.root))


def main():
    os.umask(0o077)
    os.environ.pop("MATTERKEEP_PERSONAL_ROOT", None)
    if sys.argv[1:] == ["--live"]:
        if CHECKOUT != Path.home() / "GitHub/InnerSanctum" or BHO.resolve() != BHO:
            raise ValueError("Wrong checkout.")
        root, registry = BHO / "OKF", Path.home() / ".local/share/matterkeep"
    elif len(sys.argv) == 3 and sys.argv[1] == "--fixture":
        base = Path(sys.argv[2])
        root, registry = base / "firm", base / "runtime"
        if (not base.is_absolute() or any((p / ".git").exists() for p in (base, *base.parents))
                or base == Path.home() or base.is_relative_to(Path.home() / "GitHub")
                or "SynologyDrive" in base.parts):
            raise ValueError("A fixture must be outside repositories.")
        os.environ["MATTERKEEP_PERSONAL_ROOT"] = str(base / "personal")
    else:
        raise ValueError("Select a task target.")
    if any(p.resolve(strict=True) != p or not p.is_dir() for p in (root, registry)):
        raise ValueError("Invalid registered root.")
    os.environ.update(BHO_OKF_ROOT=str(root), MATTERKEEP_DATA_ROOT=str(registry))
    from event_delete import DeletionRefused
    from writer import Conflict

    adapter = Work(root)
    try:
        result = records.run(root, json.loads(sys.stdin.buffer.read(65536)), adapter, work=True)
    except (records.Stale, Conflict):
        return {"conflict": True}
    except DeletionRefused:
        return {"referenced": True}
    if adapter.authorize() != adapter.store:
        raise ValueError("Workspace changed.")
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(main()))
    except Exception:
        # Never forward task text, filesystem details or registry errors.
        sys.exit(2)
