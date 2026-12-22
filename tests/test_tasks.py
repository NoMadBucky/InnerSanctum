"""Personal task integration exercises only disposable external bundles."""

import json
from uuid import uuid4

import pytest

from innersanctum import tasks, writer
from innersanctum.schema import Refused, document


@pytest.fixture
def root(tmp_path):
    folder = tmp_path.resolve() / "test"
    (folder / "Events/tasks").mkdir(parents=True)
    (folder / "index.md").write_text('# Fixture\n')
    (folder / "log.md").write_text("# History\n\n## 2000-01-01\n\n* Start\n")
    (folder / "Events/tasks/index.md").write_text("""# Synthetic tasks

```yaml
okf_schema:
  type: Task
  directory: Events/tasks
  required: [id, type, title]
  fields:
    id: {type: bho}
    type: {const: Task}
    due: {type: date}
    completed: {type: date}
    tags: {type: list, items: string}
    task_status: {type: string}
```

## Directory Listing
""")
    return folder


def call(root, action="list", **payload):
    data = {"action": action, "requestId": uuid4().hex, **payload}
    return tasks.handle(root, None, "test:fixture", json.dumps(data).encode())


def test_create_edit_complete_delete(root):
    draft = dict(title="First [draft]", project="design", due="2027-02-04T10:32", text="Body.")
    saved = call(root, "create", **draft)
    item, = call(root)["items"]
    assert item["id"] == saved["saved"] and item["id"].startswith("personal:")
    assert item["due"].startswith("2027-02-04T10:32:00") and item["project"] == "design"
    path = root / "Events/tasks" / (item["id"].split(":")[1] + ".md")
    first = document(path.read_text())[0]
    assert first["task_status"] == "Pending" and first["tags"] == ["Personal", "inner-sanctum:project:design"]
    assert "text" not in item and "description" not in item
    details = call(root, "detail", **item)
    assert details["text"].strip() == "# First [draft]\n\nBody."
    edit = {**item, "title": "Revised", "project": "", "due": "", "text": details["text"]}
    call(root, "edit", **edit)
    fields, body, _ = document(path.read_text())
    assert fields["title"] == "Revised" and "due" not in fields
    assert fields["tags"] == ["Personal"] and fields["generated"] == first["generated"]
    assert body.strip() == "# Revised\n\nBody."
    assert "Revised" in path.with_name("index.md").read_text()
    assert call(root, "edit", **edit) == {"conflict": True}
    assert call(root, "delete", confirm=item["id"], **item) == {"conflict": True}
    call(root, "complete", **call(root)["items"][0])
    assert document(path.read_text())[0]["completed"]
    call(root, "reopen", **call(root)["items"][0])
    updated, = call(root)["items"]
    assert updated["status"] == "Pending" and "completed" not in document(path.read_text())[0]
    with pytest.raises(Refused):
        call(root, "delete", **updated)
    call(root, "delete", confirm=updated["id"], **updated)
    assert not path.exists() and path.name not in path.with_name("index.md").read_text()
    assert call(root)["items"] == [] and "Delete" in (root / "log.md").read_text()
    assert len(list((root / writer.STATE).glob("receipt-*.json"))) == 5


def test_monthly_and_archived_records(root):
    folder = root / "Events/tasks/2026-10"
    (folder / "completed").mkdir(parents=True)
    path = folder / "1234567.md"
    (folder / "index.md").write_text("# Tasks\n\n## Directory Listing\n\n* [Old](1234567.md)\n")
    path.write_text("""---
id: bho:1234567
type: Task
title: Old
task_status: In Progress
due: 2026-09-01T02:30:22-05:00
assignees: [okf://BHO/People/2627252.md]
tags: [Home]
sources: [{title: Primary}]
verified: {by: reviewer}
generated: {by: test, at: 2026-08-05}
---

## Original heading
""")
    old = document(path.read_text())[0]
    item, = call(root)["items"]
    assert item["assignment"] == "mine" and item["project"] == ""
    call(root, "edit", **{**item, "due": "2026-09-01T02:30:22", "project": "bijou",
                          "text": call(root, "detail", **item)["text"], "title": "New"})
    updated, body, _ = document(path.read_text())
    assert updated == {**old, "title": "New", "tags": ["Home", "inner-sanctum:project:bijou"]}
    assert body.strip() == "## Original heading"
    path.rename(folder / "completed" / path.name)
    record, = call(root)["items"]
    assert record["archived"]
    with pytest.raises(Refused):
        call(root, "delete", **record, confirm=record["id"])


def test_invalid_target_pending_write_and_links(root):
    for change in ({"project": "bho"}, {"title": "Two\nlines"}, {"due": "2027-02-31"}):
        with pytest.raises(Refused):
            call(root, "create", **{"project": "design", "title": "Test", "due": "", "text": "", **change})
    assert call(root)["items"] == []
    (root / writer.STATE).mkdir(exist_ok=True, mode=0o700)
    (root / writer.STATE / writer.PENDING).write_text("pending")
    with pytest.raises(Refused, match="pending"):
        call(root)
    (root / writer.STATE / writer.PENDING).unlink()
    (root / "Events/tasks/1234567.md").symlink_to(root / "index.md")
    with pytest.raises(Refused):
        call(root)
