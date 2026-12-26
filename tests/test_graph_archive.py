import json
import os

import pytest

from innersanctum import cli, graph_archive, graph_index, writer
from innersanctum.schema import Refused
from test_create import bundle, snapshot  # noqa: F401
from test_graph import declare
from test_handover import put, selection, transfer  # noqa: F401


DAY = "2025-04-02"
OBS = "o" + "1" * 16
COPY = "o" + "2" * 16
NOTE = "n" + "3" * 14 + "-1"
FILM = "Resources/videos/1234567.md"


def entry(key, source="Notion", **extra):
    return {"scope": "Personal", "source": source, "id": key, "title": "Orchard",
            "kind": "Note", "group": "Spring", "access": "Local copy" if source == "Obsidian" else "Export",
            "relative": "excluded path", "text": "excluded body", "open": "file:///excluded",
            **extra}


def seal(path, entries, links=()):
    directory = path / "Records.noindex"
    directory.mkdir(mode=0o700, exist_ok=True)
    manifest = b""
    for name, data in (("Records.jsonl", entries), ("Relationships.jsonl", links),
                       ("OKF matches.json", {r["id"]: r["okf"] for r in entries if "okf" in r})):
        raw = json.dumps(data) if isinstance(data, dict) else "".join(json.dumps(d) + "\n" for d in data)
        put(directory / name, raw.encode())
        manifest += f"{writer.digest(raw.encode())}  Records.noindex/{name}\n".encode()
    put(path / "SHA256SUMS.txt", manifest)
    pin = writer.digest(manifest)
    put(path / "SEALED.json", json.dumps({"snapshot": DAY, "positions": len(entries), "sha256": pin}).encode())
    return ["--archive", str(path), "--expect-archive", pin]


@pytest.fixture
def archive(tmp_path):
    path = tmp_path.resolve() / f"Knowledge archive - {DAY}"
    path.mkdir(mode=0o700)
    return path


def read(root, args, capsys):
    assert cli.main(["graph", "--bundle", str(root), *args]) == 0
    return json.loads(capsys.readouterr().out)


def test_personal_projection_preserves_ids_paths_and_direction_without_copying_text(bundle, archive, capsys):
    declare(bundle)
    reader = (archive / "Start here.html").as_uri()
    original = (archive.parent / f"Evernote - {DAY}" / "Start here.html").as_uri()
    (bundle / "guide.md").write_text(
        f"---\ntype: Note\nresource: {reader}\n---\n[Book]({reader}#obsidian) [Note]({original}#{NOTE}) "
        f"[Other]({reader}#p2) [Unknown]({reader}#p88) [Unrelated](file:///external.html#p1)")
    match = {"path": FILM, "id": "bho:1234567", "kind": "Video", "revision": writer.digest((bundle / FILM).read_bytes())}
    entries = [entry(OBS, "Obsidian", okf=match, aliases=["Blossom"], same=[COPY], sha256="f" * 64, bytes=32),
               entry(COPY, "Obsidian", same=[OBS], sha256="f" * 64, bytes=32),
               entry("p1", kind="Markdown page", tags=["Garden", "password: excluded"]),
               entry("p1:r1", kind="CSV row", journal=True, date="2024-02-18"),
               entry(NOTE, "Evernote"), entry(NOTE + ":a1", "Evernote", kind="Embedded file"),
               entry("p2", scope="Work", title="excluded"), entry("p3", scope="Other", title="excluded"),
               entry("p4", access="Restricted locator", title="excluded"), entry("p5", limited=True, title="excluded"),
               entry("l1", "Logseq", title="excluded"), entry("p6", version=True, title="excluded")]
    links = [{"owner": src, "target": dst, "status": status, "mode": mode, "mention": "excluded"}
             for src, dst, status, mode in [
                 (NOTE, NOTE + ":a1", "Resolved", "Attachment"),
                 ("p1", "p2", "Resolved", "Page link"), ("p3", "p1", "Resolved", "Page link"),
                 (OBS, "p1", "Resolved", "Page link"), (OBS, "p1", "Resolved", "Embed"),
                 (OBS, "p1", "Resolved", "Embed"), ("p1", OBS, "Ambiguous", "Page link"),
                 ("p1:r1", "p1", "Candidate", "Possible row page"), ("p1", NOTE, "Candidate", "Possible earlier import"),
                 ("p1", NOTE, "Resolved", "excluded")]]
    args = seal(archive, entries, links)
    before = snapshot(bundle)
    base = read(bundle, [], capsys)
    assert "archive" not in base
    result = read(bundle, args, capsys)
    assert result == read(bundle, args, capsys)
    assert snapshot(bundle) == before and not (bundle / writer.STATE).exists()
    assert "excluded" not in json.dumps(result) and match["revision"] not in json.dumps(result)
    assert str(archive) not in json.dumps(result)
    assert result["archive"] == {"date": DAY, "sources": {"Obsidian": 2, "Evernote": 2, "Notion": 2},
                                 "matched": 1, "possible": 2, "stale": 0, "root": f"archive:{DAY}:root"}
    records = {n["archive"]["id"]: n for n in result["nodes"] if "archive" in n}
    assert set(records) == {OBS, COPY, NOTE, NOTE + ":a1", "p1", "p1:r1"}
    assert records[OBS]["id"] == FILM[:-3] and records[OBS]["type"] == "Video"
    assert records[OBS]["archive"]["aliases"] == ["Blossom"]
    assert records["p1:r1"]["archive"]["journal"]
    assert records["p1"]["archive"]["tags"] == ["Garden"]
    edges = {(e["source"], e["target"]): e["via"] for e in result["links"]}
    assert len(edges) == len(result["links"])
    prefix = f"archive:{DAY}:"
    assert edges["guide", prefix + "root"] == edges["guide", prefix + "Obsidian"] == ["Archive citation"]
    assert edges["guide", prefix + NOTE] == ["Archive citation"]
    assert edges[FILM[:-3], prefix + "p1"] == ["Embed", "Page link"]
    assert edges[FILM[:-3], prefix + COPY] == ["Identical file bytes"]
    assert edges[prefix + NOTE, prefix + NOTE + ":a1"] == ["Attachment"]
    assert not any(a in {prefix + "p1", prefix + "p1:r1"} for a, _ in edges)
    assert all(any(n["id"] == b for n in result["nodes"]) for _, b in edges)
    (bundle / FILM).write_text((bundle / FILM).read_text() + "changed\n")
    changed = read(bundle, args, capsys)
    assert changed["archive"]["stale"] == 1 and changed["archive"]["matched"] == 0
    assert next(n for n in changed["nodes"] if n["id"] == prefix + OBS)["archive"]["stale"]
    assert "archive" not in next(n for n in changed["nodes"] if n["id"] == FILM[:-3])


def test_archive_redacts_sensitive_labels_and_only_uses_verified_pairs(bundle, archive, capsys):
    declare(bundle)
    copies = {"same": ["p1"], "sha256": "e" * 64, "bytes": 5}
    args = seal(archive, [
        entry("p1", title="Password: excluded", aliases=["Peach", "https://excluded.example"],
              group="excluded API key", tags=["excluded token", "Summer"], issues=["excluded detail"],
              same=["p2", "p3", "p4", "p5", "p6", "p7"], sha256="e" * 64, bytes=5),
        entry("p2", **copies),
        entry("p3", kind="CSV row", **copies),
        entry("p4", **{**copies, "bytes": 1}),
        entry("p5", **{**copies, "sha256": "b" * 64}),
        entry("p6", **{**copies, "same": []}),
        entry("p7", scope="Other", **copies),
    ])
    result = read(bundle, args, capsys)
    assert "excluded" not in json.dumps(result)
    prefix = f"archive:{DAY}:"
    card = next(n for n in result["nodes"] if n["id"] == prefix + "p1")
    assert card["title"] == "See original title in archive"
    assert card["archive"]["review"] and card["archive"]["group"] == "Other collection"
    assert card["archive"]["tags"] == ["Summer"] and card["archive"]["aliases"] == ["Peach"]
    pairs = [(e["source"], e["target"]) for e in result["links"] if "Identical file bytes" in e["via"]]
    assert pairs == [(prefix + "p1", prefix + "p2")]


def test_archive_does_not_collapse_conflicting_claims_to_one_concept(bundle, archive, capsys):
    declare(bundle)
    match = {"path": FILM, "id": "bho:1234567", "kind": "Video", "revision": writer.digest((bundle / FILM).read_bytes())}
    args = seal(archive, [entry(OBS, "Obsidian", okf=match), entry(COPY, "Obsidian", okf=match)])
    assert cli.main(["graph", "--bundle", str(bundle), *args]) == 2
    output = capsys.readouterr()
    assert "Conflicting archive citations" in output.err and not output.out


@pytest.mark.parametrize("problem", ["no pin", "no archive", "wrong pin", "changed", "public", "link", "hardlink",
                                     "directory link", "invalid id", "duplicate", "empty", "oversize"])
def test_refuse_unpinned_damaged_or_ambiguous_input(bundle, archive, capsys, problem, monkeypatch):
    declare(bundle)
    entries = [entry("p0", title="excluded")]
    if problem == "duplicate":
        entries.append(entry("p0", scope="Work"))
    if problem == "invalid id":
        entries.append(entry("../../excluded"))
    if problem == "empty":
        entries.clear()
    args = seal(archive, entries)
    directory = archive / "Records.noindex"
    file = directory / "Records.jsonl"
    if problem == "no pin":
        args = args[:2]
    if problem == "no archive":
        args = args[2:]
    if problem == "wrong pin":
        args[-1] = "0" * 64
    if problem == "changed":
        file.write_text(file.read_text() + "\n")
    if problem == "public":
        file.chmod(0o644)
    if problem in {"link", "hardlink", "directory link"}:
        item = directory if problem == "directory link" else file
        dest = item.rename(archive.parent / "excluded")
        (os.link if problem == "hardlink" else os.symlink)(dest, item)
    if problem == "oversize":
        monkeypatch.setitem(graph_archive.FILES, "Records.jsonl", 1)
    assert cli.main(["graph", "--bundle", str(bundle), *args]) == 2
    capture = capsys.readouterr()
    assert not capture.out and "excluded" not in capture.err


def test_archive_cannot_replace_the_personal_read_guard(selection, archive, capsys):
    checkout, root, _, receipt = selection
    transfer(selection)
    declare(root)
    before = snapshot(root)
    args = ["graph", "--live-checkout", str(checkout), *seal(archive, [entry("p1")])]
    assert cli.main(args) == 2
    assert "Pin the adopted checkout for the Personal knowledge graph" in capsys.readouterr().err
    assert cli.main([*args, "--expect-adoption", receipt]) == 0
    assert json.loads(capsys.readouterr().out)["archive"]["sources"] == {"Notion": 1}
    assert snapshot(root) == before
    (root / writer.STATE).mkdir(mode=0o700)
    put(root / writer.STATE / writer.PENDING, b"unfinished")
    assert cli.main([*args, "--expect-adoption", receipt]) == 2
    assert "pending" in capsys.readouterr().err


def test_journal_calendar_crosses_sources_without_equating_dates_or_counting_rows(bundle, archive, capsys):
    declare(bundle)
    reader = (archive / "Start here.html").as_uri()
    (bundle / "guide.md").write_text(
        f"---\ntype: Note\n---\n[Entries]({reader}#journal) [Year]({reader}#journal/2023)")
    args = seal(archive, [
        entry(NOTE, "Evernote", journal=True, date="2023-03-01"),
        entry("p7", kind="Markdown page", journal=True, date="2023-03-01"),
        entry("p7:r1", kind="CSV row", journal=True, date="2023-03-01"),
        entry(OBS, "Obsidian", kind="Journal", journal=True),
        entry(COPY, "Obsidian", kind="Task", date="2024-02-18"),
    ])
    result = read(bundle, args, capsys)
    pairs = {(e["source"], e["target"]) for e in result["links"]}
    prefix = f"archive:{DAY}:"
    year = prefix + "journal/2023"
    assert ("guide", year) in pairs and ("guide", prefix + "journal") in pairs
    assert {b for a, b in pairs if a == year} == {prefix + "p7", prefix + NOTE}
    assert (prefix + "journal/none", prefix + OBS) in pairs
    assert not any("journal/2024" in n["id"] for n in result["nodes"])
    assert next(n for n in result["nodes"] if n["id"] == prefix + COPY)["type"] == "Archived task"


@pytest.fixture
def mixed(tmp_path, bundle):
    home = tmp_path.resolve() / "home"
    directory = home / "Family History"
    directory.mkdir(mode=0o700, parents=True)
    archive = directory / f"Knowledge archive - {DAY}"
    archive.mkdir(mode=0o700)
    declare(bundle)
    reader = (archive / "Start here.html").as_uri()
    native = (directory / f"Evernote - {DAY}" / "Start here.html").as_uri()
    (bundle / "guide.md").write_text(f"---\ntype: Note\n---\n[Entry]({reader}#p1) [Note]({native}#{NOTE})")
    match = {"path": FILM, "id": "bho:1234567", "kind": "Video", "revision": writer.digest((bundle / FILM).read_bytes())}
    args = seal(archive, [
        entry(OBS, "Obsidian", okf=match, aliases=["Pear", "password excluded"], journal=True, date=DAY),
        entry(NOTE, "Evernote", title="password: excluded", tags=["token excluded"], issues=["excluded detail"]),
        entry("p1", same=["p2", "p8"], sha256="f" * 64, bytes=23),
        entry("p2", same=["p1"], sha256="f" * 64, bytes=23),
        entry("p8", scope="Work"), entry("p9", scope="Other"), entry("p10", limited=True),
        entry("p11", access="Restricted locator"), entry("l1", "Logseq"),
    ], [
        {"owner": OBS, "target": NOTE, "status": "Resolved", "mode": "Page link", "mention": "excluded"},
        {"owner": OBS, "target": NOTE, "status": "Resolved", "mode": "Embed"},
        {"owner": "p1", "target": NOTE, "status": "Candidate", "mode": "Possible earlier import"},
    ])
    seal_file = archive / "SEALED.json"
    put(seal_file, writer.json_bytes({**json.loads(seal_file.read_bytes()), "localOnly": True}))
    return home, archive, args


def test_personal_index_has_its_own_pinned_audience_and_needs_no_mixed_archive(mixed, bundle, capsys, monkeypatch):
    home, source, args = mixed
    monkeypatch.setenv("HOME", str(home))
    original = read(bundle, args, capsys)
    before = {f: f.read_bytes() for f in source.rglob("*") if f.is_file()}
    container = source.parent / graph_archive.INDEX_DIRECTORY
    command = ["--snapshot", DAY, "--expect-archive", args[-1], "--access"]
    assert graph_index.main([*command, "both"]) == 0
    preview = capsys.readouterr().out
    assert "Orchard" not in preview and str(home) not in preview
    plan = json.loads(preview)
    assert plan["sources"] == {"Obsidian": 1, "Notion": 2, "Evernote": 1} and not plan["installed"]
    # Two reasons for the same directed link, plus one pair of identical files.
    assert plan["links"] == 2 and plan["possible"] == 1
    assert any(link["via"] == ["Embed", "Page link"] for link in original["links"])
    assert not container.exists()
    pin = plan["sha256"]
    assert graph_index.main([*command, "local", "--install", pin]) == 2
    assert not container.exists()
    assert graph_index.main([*command, "both", "--install", pin]) == 0
    assert graph_index.main([*command, "both", "--install", pin]) == 2
    capsys.readouterr()
    folder = container / source.name
    assert set(f.name for f in folder.iterdir()) == {"Personal.json", "SHA256SUMS.txt", "SEALED.json"}
    assert all(f.stat().st_mode & 0o777 == 0o600 and f.stat().st_nlink == 1 for f in folder.iterdir())
    assert all(d.stat().st_mode & 0o777 == 0o700 for d in [folder, container])
    scope = json.loads((folder / "SEALED.json").read_bytes())
    assert scope["localOnly"] is False and scope["sourceSha256"] == args[-1] and scope["positions"] == 4
    raw = (folder / "Personal.json").read_text()
    assert not any(item in raw for item in ("excluded", "Possible earlier import", "file://", str(home), "f" * 64))
    assert {r["id"] for r in json.loads(raw)["records"]} == {OBS, NOTE, "p1", "p2"}
    assert before == {f: f.read_bytes() for f in source.rglob("*") if f.is_file()}
    source.rename(source.parent / "Offline")
    projected = ["--archive", str(folder), "--expect-archive", pin]
    assert read(bundle, projected, capsys) == original
    (bundle / FILM).write_text((bundle / FILM).read_text() + "edited")
    assert read(bundle, projected, capsys)["archive"]["stale"] == 1


def test_interrupted_index_install_cannot_be_read_or_silently_replaced(mixed, monkeypatch):
    home, source, args = mixed
    checkout = home / "checkout"
    pin = graph_index.prepare(home, checkout, DAY, args[-1], "both")["sha256"]
    folder = source.parent / graph_archive.INDEX_DIRECTORY / source.name
    install = writer.install

    def interrupt(state, target, data, *, absent):
        assert absent and state == folder
        if target.name == "SEALED.json":
            raise OSError("Interrupted before final seal")
        install(state, target, data, absent=absent)

    monkeypatch.setattr(writer, "install", interrupt)
    with pytest.raises(OSError, match="Interrupted"):
        graph_index.prepare(home, checkout, DAY, args[-1], "both", pin)
    assert {file.name for file in folder.iterdir()} == {"Personal.json", "SHA256SUMS.txt"}
    with pytest.raises(Refused):
        graph_archive.load(folder, pin, checkout)
    with pytest.raises(Refused, match="already exists"):
        graph_index.prepare(home, checkout, DAY, args[-1], "both", pin)
    assert json.loads((source / "SEALED.json").read_bytes())["localOnly"] is True


@pytest.mark.parametrize("problem", ["seal", "unreviewed", "extra", "unsafe label", "path", "unresolved",
                                     "unknown field", "hardlink", "public folder", "unapproved snapshot"])
def test_index_rejects_audience_edits_and_unexpected_data(mixed, bundle, capsys, problem):
    home, source, args = mixed
    checkout = home / "checkout"
    plan = graph_index.prepare(home, checkout, DAY, args[-1], "local")
    pin = plan["sha256"]
    graph_index.prepare(home, checkout, DAY, args[-1], "local", pin)
    root = source.parent / graph_archive.INDEX_DIRECTORY / source.name
    file, seal_file = root / "Personal.json", root / "SEALED.json"
    envelope = json.loads(seal_file.read_bytes())
    assert envelope["localOnly"] is True
    if problem == "seal":
        put(seal_file, writer.json_bytes({**envelope, "localOnly": False}) + b"\n")
    elif problem == "unreviewed":
        put(file, file.read_bytes() + b" ")
    elif problem == "hardlink":
        os.link(file, root / "other")
    elif problem == "public folder":
        root.parent.chmod(0o755)
    elif problem == "unapproved snapshot":
        pin = args[-1]
    else:
        data = json.loads(file.read_bytes())
        if problem == "extra":
            data["records"][0]["text"] = "excluded"
        if problem == "unsafe label":
            data["records"][0]["title"] = "password excluded"
        if problem == "path":
            data["claims"][OBS][0] = "../excluded.md"
        if problem == "unresolved":
            data["links"].append(["p2", "p8", "Page link"])
        if problem == "unknown field":
            data["raw"] = "excluded"
        put(file, writer.json_bytes(data) + b"\n")
        manifest = f"{writer.digest(file.read_bytes())}  Personal.json\n".encode()
        pin = writer.digest(manifest)
        put(root / "SHA256SUMS.txt", manifest)
        put(seal_file, writer.json_bytes({**envelope, "sha256": pin}) + b"\n")
    assert cli.main(["graph", "--bundle", str(bundle), "--archive", str(root), "--expect-archive", pin]) == 2
    result = capsys.readouterr()
    assert not result.out and "excluded" not in result.err
