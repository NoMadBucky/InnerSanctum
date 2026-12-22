"""Build two entirely synthetic OKF stores for the browser integration test."""

import os
from pathlib import Path
import sys


base = Path(sys.argv[1])
if (base.resolve(strict=True) != base or any(base.iterdir())
        or any((p / ".git").exists() for p in (base, *base.parents))):
    raise ValueError("Expected an empty external test folder.")

os.umask(0o077)
firm = base / "firm"
os.environ.update(BHO_OKF_ROOT=str(firm), MATTERKEEP_DATA_ROOT=str(base / "runtime"),
                  MATTERKEEP_PERSONAL_ROOT=str(base / "personal"))
code = Path(__file__).resolve().parents[3] / "BHO"
sys.path[:0] = [str(code / "website"), str(code / "Tools"), str(code)]
from workspaces import Registry


for folder in (firm, base / "bundle"):
    tasks = folder / "Events/tasks"
    tasks.mkdir(parents=True)
    for target in (folder, folder / "Events"):
        (target / "index.md").write_text("# Fixture\n\n## Directory Listing\n")
    (folder / "log.md").write_text("# History\n\n## 2000-01-01\n\n* Start\n")
    date_type = "datetime" if folder == firm else "date"
    (tasks / "index.md").write_text(f"""# Fixture tasks

```yaml
okf_schema:
  type: Task
  directory: Events
  required: [id, type, title, task_status]
  fields:
    id: {{type: bho}}
    type: {{const: Task}}
    title: {{type: string}}
    task_status: {{type: enum, values: [Pending, "In Progress", Completed, Failed]}}
    created: {{type: {date_type}}}
    completed: {{type: {date_type}}}
    due: {{type: {date_type}}}
    assignees: {{type: bho, allow_list: true}}
```

## Directory Listing

* [Example](1234567.md)
""")
    # Both stores may have a task with the exact same numeric ID.
    example = ("title: Prepare agenda\ndue: 2027-05-04\nassignees: [bho:2627252]"
               if folder == firm else "title: Choose frame")
    (tasks / "1234567.md").write_text(f"""---
id: bho:1234567
type: Task
task_status: Pending
{example}
---

Example notes.
""")
(firm / "People").mkdir()
(firm / "People/2627252.md").write_text("---\nid: bho:2627252\ntype: Person\ntitle: Fixture\n---\n")
registry = Registry.configured(firm)
registry.initialize()
registry.provision("2627252", "human:barry-j-blonien")
