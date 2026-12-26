"""Project a pinned, local Knowledge archive into a read-only Personal graph."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date
import json
from pathlib import Path
import re

from . import handover, writer
from .graph import label
from .schema import ID, Refused


# These are addresses within the dated reader, never filesystem paths.
SOURCES = {
    "Evernote": ("Export", re.compile(r"n[0-9a-f]{14}-[1-9]\d{0,8}(?::a[1-9]\d{0,8})?", re.ASCII)),
    "Notion": ("Export", re.compile(r"p\d{1,9}(?::r[1-9]\d{0,8})?", re.ASCII)),
    "Obsidian": ("Local copy", re.compile(r"o[0-9a-f]{16}")),
}
MODES = {"Attachment", "Embed", "File property", "Markdown image", "Markdown link",
         "Notion link", "Page link", "Row in", "Same Notion ID", "Vault link"}
KINDS = {"Note": "Archived note", "Journal": "Archived journal", "Task": "Archived task",
         "Event": "Archived event", "Document": "Archived document", "Base": "Obsidian Base",
         "Markdown page": "Notion page", "CSV row": "CSV row", "CSV table": "CSV table",
         "Attachment": "Attachment", "Embedded file": "Embedded file"}
FILES = {"Records.jsonl": 32 << 20, "Relationships.jsonl": 16 << 20, "OKF matches.json": 4 << 20}
MAX_POSITIONS = 50_000
MAX_LINKS = 100_000
INDEX_DIRECTORY = "Personal graph indexes.noindex"
INDEX_FORMAT = "personal-graph-v1"
INDEX_LIMIT = 16 << 20
SENSITIVE = re.compile(
    r"password|passwd|passphrase|private[ _-]?key|api[ _-]?key|recovery[ _-]?(?:code|key)|"
    r"\b(?:secret|token|otp|pin|bearer)\b|://|\b\d{3}-\d{2}-\d{4}\b|"
    r"\b(?:\d[ -]?){13,19}\b|\b[a-z0-9_+=/-]{32,}\b", re.I)


def safe_label(value, limit, fallback=""):
    if not isinstance(value, str) or SENSITIVE.search(value):
        return fallback
    return label(value, limit) or fallback


def unique(pairs):
    obj = dict(pairs)
    if len(pairs) != len(obj):
        raise ValueError
    return obj


def rows(data, limit):
    for i, line in enumerate(data.splitlines()):
        if i >= limit:
            raise ValueError
        row = json.loads(line, object_pairs_hook=unique)
        if not isinstance(row, dict):
            raise ValueError
        yield row


def private_bytes(path, limit):
    before = handover.stamp(handover.owned(path, directory=False))
    data = writer.read_file(path, limit=limit)
    if handover.stamp(handover.owned(path, directory=False)) != before:
        raise Refused("The archive changed during the read.")
    return data


def verified_inputs(root, pin):
    """Only open fixed metadata files. Never follow a manifest entry or a note link."""
    directory = root / "Records.noindex"
    for folder in (root, directory):
        handover.owned(folder, directory=True)
    seal = json.loads(private_bytes(root / "SEALED.json", 4096), object_pairs_hook=unique)
    day = date.fromisoformat(seal["snapshot"]).isoformat()
    manifest = private_bytes(root / "SHA256SUMS.txt", 4 << 20)
    if (root.name != f"Knowledge archive - {day}" or seal["snapshot"] != day
            or seal["sha256"] != pin or writer.digest(manifest) != pin):
        raise Refused("The Knowledge archive does not match the approved snapshot.")
    expected = {}
    for line in manifest.decode().splitlines():
        digest, _, name = line.partition("  Records.noindex/")
        if name in FILES:
            if name in expected or not writer.REVISION.fullmatch(digest):
                raise ValueError
            expected[name] = digest
    data = {}
    for name, limit in FILES.items():
        data[name] = private_bytes(directory / name, limit)
        if writer.digest(data[name]) != expected.get(name):
            raise Refused("Knowledge archive metadata failed checksum verification.")
    count = seal["positions"]
    if type(count) is not int or not 0 < count <= MAX_POSITIONS:
        raise ValueError
    return day, count, data


def metadata(row):
    """Positive field list: no paths, bodies, previews, attachment bytes or URLs."""
    info = {"id": row["id"], "source": row["source"],
            "title": safe_label(row["title"], 300, "See original title in archive"),
            "group": safe_label(row["group"], 120, "Other collection"),
            "kind": row["kind"] if row["kind"] in KINDS else "Record"}
    for key in ("tags", "aliases"):
        values = row.get(key, [])
        if not isinstance(values, list):
            raise ValueError
        filtered = [text for item in values[:24] if (text := safe_label(item, 80))]
        if filtered:
            info[key] = filtered
    if row.get("date"):
        info["date"] = date.fromisoformat(row["date"]).isoformat()
        info["dateFrom"] = safe_label(row.get("dateFrom"), 60)
    if row.get("journal") is True:
        info["journal"] = True
    if row.get("issues"):
        info["review"] = True
    return info


def load(path, pin, checkout, bundle=None):
    if not path or not pin or not writer.REVISION.fullmatch(pin):
        raise Refused("Supply both --archive and --expect-archive with an approved manifest SHA-256.")
    root = writer.external_root(path, checkout)
    if bundle is not None and (root.is_relative_to(bundle) or bundle.is_relative_to(root)):
        raise Refused("Keep the Knowledge archive separate from the bundle.")
    try:
        if root.parent.name == INDEX_DIRECTORY:
            return read_index(root, pin)
        day, count, data = verified_inputs(root, pin)
        matches = json.loads(data["OKF matches.json"], object_pairs_hook=unique)
        if not isinstance(matches, dict):
            raise ValueError
        seen, records, claims, copies = set(), {}, {}, {}
        for row in rows(data["Records.jsonl"], MAX_POSITIONS):
            key = row["id"]
            if not isinstance(key, str) or key in seen:
                raise ValueError
            seen.add(key)
            source = row["source"]
            if row["scope"] != "Personal" or source not in SOURCES:
                continue
            access, pattern = SOURCES[source]
            if row["access"] != access or row.get("limited") or row.get("version"):
                continue
            if not pattern.fullmatch(key):
                raise ValueError
            records[key] = metadata(row)
            if "okf" in row or key in matches:
                match = matches[key]
                if source != "Obsidian" or row["okf"] != match:
                    raise ValueError
                claims[key] = tuple(match[k] for k in ("path", "id", "kind", "revision"))
                if not all(isinstance(v, str) for v in claims[key]):
                    raise ValueError
            # Row hashes describe the whole CSV. Only compare nonempty files
            # explicitly identified as copies by the archive.
            if (isinstance(row.get("same"), list) and row["same"] and row["kind"] != "CSV row"
                    and type(row.get("bytes")) is int and row["bytes"] > 0
                    and writer.REVISION.fullmatch(row.get("sha256", ""))):
                copies[key] = (row["sha256"], row["bytes"], set(row["same"]))
        if len(seen) != count or not records:
            raise ValueError
        links, possible = set(), set()
        for row in rows(data["Relationships.jsonl"], MAX_LINKS):
            a, b, mode = row["owner"], row.get("target"), row["mode"]
            if a not in records or b not in records:
                continue
            if row["status"] == "Resolved" and mode in MODES:
                links.add((a, b, mode))
            elif row["status"] == "Candidate" and mode in {"Possible earlier import", "Possible row page"}:
                possible.add((a, b, mode))
        for a, (digest, size, others) in copies.items():
            for b in others:
                if (b in copies and a < b and (digest, size) == copies[b][:2] and a in copies[b][2]):
                    links.add((a, b, "Identical file bytes"))
        return Archive(root, day, records, claims, links, len(possible))
    except (OSError, ValueError, TypeError, KeyError, RecursionError, OverflowError):
        raise Refused("Cannot verify the selected Knowledge archive metadata.") from None


@dataclass
class Archive:
    root: Path
    day: str
    records: dict
    claims: dict
    links: set
    possible: int

    def reference(self, value):
        """Resolve existing OKF citations to this snapshot, including its native readers."""
        if not isinstance(value, str) or not value.startswith("file:"):
            return None
        location, _, fragment = value.partition("#")
        if location == (self.root / "Start here.html").as_uri():
            if not fragment:
                return "root"
            if fragment in self.records or re.fullmatch(r"journal(?:/(?:[0-9]{4}|none))?", fragment):
                return fragment
            for source in SOURCES:
                if fragment == source.lower():
                    return source
        for source in ("Notion", "Evernote"):
            reader = self.root.parent / f"{source} - {self.day}" / "Start here.html"
            if location == reader.as_uri():
                if not fragment:
                    return source
                if self.records.get(fragment, {}).get("source") == source:
                    return fragment
        return None

    def extend(self, result, identities, citations):
        nodes = {node["id"]: node for node in result["nodes"]}
        edges = defaultdict(set)
        for link in result["links"]:
            edges[link["source"], link["target"]].update(link["via"])
        prefix = f"archive:{self.day}:"
        if any(key.startswith(prefix) for key in nodes):
            raise Refused("An archive ID conflicts with an existing concept path.")

        def add(key, kind, title, description):
            identifier = prefix + key
            nodes[identifier] = {"id": identifier, "type": kind, "title": title,
                                 "description": description, "tags": [], "virtual": True}
            return identifier

        totals = Counter(info["source"] for info in self.records.values())
        groups = Counter((info["source"], info["group"]) for info in self.records.values())
        start = add("root", "Archive index", "Personal archive",
                    f"{len(self.records):,} records from the {self.day} snapshot. Choose a collection below.")
        targets = {"root": start}
        for source, count in sorted(totals.items()):
            targets[source] = add(source, "Archive source", source, f"{count:,} records · {self.day}")
            edges[start, targets[source]].add("Source")
        folders = {}
        for (source, group), count in sorted(groups.items()):
            key = "group:" + writer.digest(writer.json_bytes([source, group]))
            folder = add(key, "Archive collection", group, f"{source} · {count:,} records")
            folders[source, group] = folder
            edges[targets[source], folder].add("Collection")

        # Mirror the archive's journal calendar. A CSV row can describe a
        # page, so only the journal notes and pages belong on the calendar.
        years = defaultdict(list)
        matched = 0
        for key, info in self.records.items():
            source = info["source"]
            path, *identity = self.claims.get(key, ("",))
            if path and identities.get(path) == tuple(identity):
                identifier = path[:-3]
                if "archive" in nodes[identifier]:
                    raise Refused("Conflicting archive citations for a Personal concept.")
                matched += 1
            else:
                identifier = add(key, KINDS.get(info["kind"], "Archive record"), info["title"], "")
                if path:
                    info = {**info, "stale": True}
            targets[key] = identifier
            nodes[identifier]["archive"] = info
            edges[folders[source, info["group"]], identifier].add("Collection member")
            if info.get("journal") and info["kind"] in {"Note", "Journal", "Markdown page"}:
                years[info.get("date", "none")[:4]].append(identifier)
        if years:
            calendar = add("journal", "Archive index", "Journals by year",
                           f"{sum(map(len, years.values())):,} journal notes and pages. Dates come from each source.")
            targets["journal"] = calendar
            edges[start, calendar].add("Journal index")
            for year, members in sorted(years.items()):
                name = "Undated" if year == "none" else year
                key = "journal/" + year
                targets[key] = add(key, "Journal year", name, f"{len(members):,} journal notes and pages")
                edges[calendar, targets[key]].add("Journal year")
                for member in members:
                    edges[targets[key], member].add("Journal entry")
        for a, b, mode in sorted(self.links):
            edges[targets[a], targets[b]].add(mode)
        for node, address in sorted(citations):
            if address in targets:
                edges[node, targets[address]].add("Archive citation")

        result["nodes"] = list(nodes.values())
        result["links"] = [{"source": a, "target": b, "via": sorted(via)} for (a, b), via in edges.items()]
        result["archive"] = {"date": self.day, "root": start, "sources": dict(totals),
                             "matched": matched, "stale": len(self.claims) - matched, "possible": self.possible}


def index_files(archive, source_pin, local_only):
    """Seal only the projected Personal records. The audience is part of the pinned bytes."""
    header = {"format": INDEX_FORMAT, "snapshot": archive.day, "sourceSha256": source_pin,
              "localOnly": local_only, "positions": len(archive.records)}
    # Preserve source order for stable navigation. Only the count of proposed
    # links leaves the mixed archive. Recheck OKF claims against each live read.
    payload = writer.json_bytes({**header, "records": list(archive.records.values()), "claims": archive.claims,
                                 "links": sorted(archive.links), "possible": archive.possible}) + b"\n"
    if len(payload) > INDEX_LIMIT:
        raise Refused("The Personal index exceeds the dashboard limit.")
    manifest = f"{writer.digest(payload)}  Personal.json\n".encode()
    seal = writer.json_bytes({**header, "sha256": writer.digest(manifest)}) + b"\n"
    return {"Personal.json": payload, "SHA256SUMS.txt": manifest, "SEALED.json": seal}


def read_index(root, pin):
    """Open a separately approved Personal index without opening its source archive."""
    for folder in (root.parent, root):
        handover.owned(folder, directory=True)
    seal = private_bytes(root / "SEALED.json", 4096)
    manifest = private_bytes(root / "SHA256SUMS.txt", 256)
    raw = private_bytes(root / "Personal.json", INDEX_LIMIT)
    if writer.digest(manifest) != pin or manifest != f"{writer.digest(raw)}  Personal.json\n".encode():
        raise Refused("The Personal index does not match its approved manifest.")
    # Existing citations name the original local readers. Only compare their addresses.
    return decode_index(root.parent.parent / root.name, raw, seal)


def decode_index(source, raw, seal):
    data = json.loads(raw, object_pairs_hook=unique)
    day = date.fromisoformat(data["snapshot"]).isoformat()
    if (source.name != f"Knowledge archive - {day}" or not writer.REVISION.fullmatch(data["sourceSha256"])
            or type(data["localOnly"]) is not bool or type(data["possible"]) is not int
            or not 0 <= data["possible"] <= MAX_LINKS or not 0 < len(data["records"]) <= MAX_POSITIONS
            or len(data["links"]) > MAX_LINKS or not isinstance(data["claims"], dict)):
        raise ValueError
    records, claims, links = {}, {}, set()
    for row in data["records"]:
        key = row["id"]
        if key in records or not SOURCES[row["source"]][1].fullmatch(key):
            raise ValueError
        records[key] = metadata({**row, "issues": row.get("review")})
    for key, claim in data["claims"].items():
        path, identity, kind, revision = claim
        if (records[key]["source"] != "Obsidian" or not writer.concept_path(path)
                or not ID.fullmatch(identity) or not kind or safe_label(kind, 100) != kind
                or not writer.REVISION.fullmatch(revision)):
            raise ValueError
        claims[key] = (path, identity, kind, revision)
    for a, b, mode in data["links"]:
        if a not in records or b not in records or (mode not in MODES and mode != "Identical file bytes"):
            raise ValueError
        links.add((a, b, mode))
    archive = Archive(source, day, records, claims, links, data["possible"])
    expected = index_files(archive, data["sourceSha256"], data["localOnly"])
    if expected["Personal.json"] != raw or expected["SEALED.json"] != seal:
        raise Refused("Unexpected fields or audience in the Personal index.")
    return archive
