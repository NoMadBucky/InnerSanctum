import json
import os

import pytest

from innersanctum import cli, graph, readiness, writer
from innersanctum.schema import Refused
from test_create import bundle, snapshot  # noqa: F401
from test_handover import selection, transfer  # noqa: F401


def declare(root):
    (root / "index.md").write_text('---\nokf_version: "0.3"\n---\n\n# Synthetic graph\n')


@pytest.fixture
def example(bundle):  # noqa: F811
    declare(bundle)
    (bundle / "a.md").write_text("""---
type: Unknown type
title: 'A <script>'
description: One line
tags: [maritime, 19, 'sea ice']
generated: {by: 'private:actor'}
sources:
  - resource: /Resources/videos/1234567.md
  - resource: /Resources/videos/1234567.md#fragment
  - resource: {scope: private}
  - resource: https://example.org/Resources/videos/1234567.md
---

Unpublished prose. [Inline](Resources/videos/1234567.md) and [again][film].

[film]: /Resources/videos/1234567.md#film

[Unwritten](unpublished-title.md) [again](unpublished-title.md#detail)
[Asset](image.bin) [Index](Resources/index.md) [README](README.md)
[Wrong case](B.md) [Offsite](https://example.org/b.md) [Outer](../b.md)
[Local anchor](#film) [Hidden](.vault/secret.md)

```markdown
[Fenced](b.md)
```

`[Inline code](b.md)` ![Image](b.md) [[b.md]]
""")
    (bundle / "b.md").write_text("---\ntype: Note\n---\n")
    (bundle / "image.bin").write_bytes(b"do not read")
    (bundle / "README.md").write_text("Not a concept")
    (bundle / "Resources/log.md").write_text("---\ntype: Log\n---\n")
    (bundle / ".vault").mkdir()
    (bundle / ".vault/secret.md").write_text("---\ntype: Secret\n---\n")
    (bundle / "invalid.md").write_text("---\ntype: Note\ntype: Other\n---\n")
    return bundle


def test_graph_is_directed_read_only_and_does_not_export_bodies_or_dangling_paths(example, capsys):
    before = snapshot(example)
    assert cli.main(["graph", "--bundle", str(example)]) == 0
    result = json.loads(capsys.readouterr().out)
    assert result == {
        "nodes": [
            {"type": "Video", "title": "1234567", "id": "Resources/videos/1234567", "tags": [], "description": ""},
            {"type": "Unknown type", "title": "A <script>", "id": "a", "tags": ["maritime", "sea ice"],
             "description": "One line", "missing": 2},
            {"type": "Note", "title": "b", "id": "b", "description": "", "tags": []},
        ],
        "links": [{"source": "a", "target": "Resources/videos/1234567", "via": ["Markdown", "sources[].resource"]}],
        "skipped": 1,
    }
    assert before == snapshot(example)
    assert not (example / writer.STATE).exists()


def test_relative_paths_tables_footnotes_and_recognized_fields(example):
    base = example / "Resources/videos"
    (base / "Sea ice.md").write_text("""---
type: Record
resource: /a.md#top
computation: ../../a.md
executor: {resource: ./1234567.md}
attester: {resource: 1234567.md}
superseded_by: ../videos/1234567.md
sources: {resource: /Resources/videos/1234567.md}
unknown: /b.md
---

| Column |
| --- |
| [A](../../a%2Emd) |

See the footnote.[^example]

[^example]: [B](/b.md)
""")
    (base / "1234567.md").write_text("---\ntype: Video\n---\n[Ice](Sea%20ice.md#x) [Self](./1234567.md)")
    links = {(link["source"], link["target"]): link["via"] for link in graph.snapshot(example)["links"]}
    ice, film = "Resources/videos/Sea ice", "Resources/videos/1234567"
    assert links == {
        ("a", film): ["Markdown", "sources[].resource"], (film, ice): ["Markdown"], (film, film): ["Markdown"],
        (ice, "a"): ["Markdown", "computation", "resource"], (ice, "b"): ["Markdown"],
        (ice, film): ["attester.resource", "executor.resource", "sources[].resource", "superseded_by"],
    }
    (base / "1234567.md").write_text("---\ntype: Video\n---\n[Changed](/b.md)")
    updated = graph.snapshot(example)
    assert [link["target"] for link in updated["links"] if link["source"] == film] == ["b"]


@pytest.mark.parametrize("href", [
    "", "#heading", "../outside.md", "%2E%2E/x.md", "/../../x.md", "//host/x.md", "file:///x.md",
    "https://[invalid/x.md", "a%2fb.md", "a%5Cb.md", "space here.md", "%FG.md", "a%00.md", "%FF.md",
    "asset.png", ".config/x.md", "a\\b.md", "mailto:info.md", 123, ["x.md"], {"path": "/x.md"},
])
def test_skip_unsafe_or_nonconcept_paths(href):
    assert graph.destination(href, "a.md") is None


def test_requires_supported_root_and_settled_unchanged_snapshot(bundle, monkeypatch):  # noqa: F811
    with pytest.raises(Refused, match="OKF 0.3"):
        graph.snapshot(bundle)
    declare(bundle)
    state = bundle / writer.STATE
    state.mkdir()
    pending = state / writer.PENDING
    pending.write_text("unfinished")
    with pytest.raises(Refused, match="pending"):
        graph.snapshot(bundle)
    assert pending.read_text() == "unfinished"
    pending.unlink()
    read = writer.read_file

    def changing(file):
        data = read(file)
        if file.name == "1234567.md":
            (bundle / "changed.md").write_text("---\ntype: Another\n---\n")
        return data

    monkeypatch.setattr(writer, "read_file", changing)
    with pytest.raises(Refused, match="changed"):
        graph.snapshot(bundle)


@pytest.mark.parametrize("link", [os.symlink, os.link])
def test_links_never_admit_external_files(example, tmp_path, link):
    outside = tmp_path / "outside.md"
    outside.write_text("---\ntype: Outside\n---\n")
    link(outside, example / "alias.md")
    with pytest.raises(Refused, match="link"):
        graph.snapshot(example)


def test_limits_are_enforced(example, monkeypatch):
    monkeypatch.setattr(graph, "MAX_REFERENCES", 1)
    with pytest.raises(Refused, match="reference limit"):
        graph.snapshot(example)
    monkeypatch.setattr(readiness, "MAX_MARKDOWN_BYTES", 1)
    with pytest.raises(Refused, match="byte limit"):
        graph.snapshot(example)


def test_adopted_checkout_requires_receipt_and_remains_untouched(selection, capsys):  # noqa: F811
    checkout, root, _, receipt = selection
    transfer(selection)
    declare(root)
    before = snapshot(root)
    args = ["graph", "--live-checkout", str(checkout)]
    assert cli.main(args) == 2
    assert "Pin the adopted checkout" in capsys.readouterr().err
    assert cli.main([*args, "--expect-adoption", "0" * 64]) == 2
    assert "expected checkpoint" in capsys.readouterr().err
    assert cli.main([*args, "--expect-adoption", receipt]) == 0
    assert json.loads(capsys.readouterr().out)["nodes"][0]["type"] == "Video"
    assert before == snapshot(root)
    assert not (root / writer.STATE).exists()
