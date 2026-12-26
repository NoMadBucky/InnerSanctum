"""Read a settled OKF v0.3 graph. References are lookups, never I/O requests."""

from pathlib import PurePosixPath
import re
from urllib.parse import unquote, urlsplit

from markdown_it import MarkdownIt
from mdit_py_plugins.footnote import footnote_plugin

from . import handover, readiness, writer
from .schema import Refused, document, read_text


MAX_REFERENCES = 50_000


def parser(archive):
    md = MarkdownIt("commonmark").enable("table").use(footnote_plugin, inline=False, move_to_end=False)
    if archive is not None:
        # markdown-it normally drops file: links. Admit only recognized local
        # reader addresses for this parse; no HTML is rendered or URI opened.
        validate = md.validateLink
        md.validateLink = lambda uri: validate(uri) or bool(archive.reference(uri))
    return md


def destination(value, path):
    if (not isinstance(value, str) or not value or value.startswith("//") or not value.isprintable()
            or any(c.isspace() for c in value)):
        return None
    try:
        uri = urlsplit(value)
        if (uri.scheme or uri.netloc or not uri.path
                or re.search(r"%(?![0-9a-f]{2})|%2f|%5c", uri.path, re.I)):
            return None
        decoded = unquote(uri.path, errors="strict")
    except ValueError:
        return None
    if not decoded.endswith(".md") or "\\" in decoded or not decoded.isprintable():
        return None
    target = writer.link_destination(value, path)
    if not target or any(part.startswith(".") for part in target.split("/")):
        return None
    return target


def references(fields, body, markdown):
    for token in markdown.parse(body):
        for child in token.children or ():
            if child.type == "link_open":
                yield "Markdown", child.attrGet("href")
    for field, value in readiness.path_fields(fields):
        yield re.sub(r"\[\d+\]", "[]", field), value


def label(value, limit):
    if not isinstance(value, str):
        return ""
    text = " ".join(value.split())
    return text if len(text) <= limit else text[:limit - 1] + "…"


def snapshot(root, successor=None, *, archive=None):
    writer.check_authority(root, successor)
    readiness.require_idle(root)
    entries = readiness.inventory(root)
    device = root.stat().st_dev
    total = 0

    def read(path):
        nonlocal total
        # The inventory already rejects symlinks and case-equivalent names.
        # Pin that entry instead of rescanning every sibling for each read.
        file = root / path
        before = file.lstat()
        if before.st_dev != device or handover.stamp(before) != entries[path][1]:
            raise Refused("Bundle changed while reading the graph.")
        raw = writer.read_file(file)
        total += len(raw)
        if total > readiness.MAX_MARKDOWN_BYTES:
            raise Refused("Graph exceeds the Markdown byte limit.")
        if handover.stamp(file.lstat()) != entries[path][1]:
            raise Refused("Bundle changed while reading the graph.")
        return raw

    if "index.md" not in entries or document(read_text(read("index.md")))[0].get("okf_version") != "0.3":
        raise Refused("The graph requires a bundle declaring OKF 0.3.")

    nodes, pairs = {}, {}
    identities, citations = {}, set()
    markdown = parser(archive)
    skipped = 0
    for path, (directory, _) in sorted(entries.items()):
        name = PurePosixPath(path).name
        if directory or not name.endswith(".md") or name in {"index.md", "log.md"}:
            continue
        raw = read(path)
        try:
            fields, body, _ = document(read_text(raw), required=False)
        except Refused:
            skipped += 1
            continue
        kind = label(fields.get("type"), 100)
        if not kind:
            continue
        tags = fields.get("tags")
        nodes[path] = {
            "id": path[:-3], "type": kind,
            "title": label(fields.get("title"), 300) or name[:-3],
            "description": label(fields.get("description"), 500),
            "tags": [tag for item in tags[:24] if (tag := label(item, 80))] if isinstance(tags, list) else [],
        }
        if archive is not None:
            # Check citations against the exact bytes read under this scan's
            # lock. Neither canonical IDs nor revisions go to the browser.
            identities[path] = (fields.get("id"), kind, writer.digest(raw))
        for via, value in references(fields, body, markdown):
            target = destination(value, path)
            if target:
                pairs.setdefault((path, target), set()).add(via)
            elif archive is not None and (address := archive.reference(value)):
                citations.add((nodes[path]["id"], address))
            if len(pairs) + len(citations) > MAX_REFERENCES:
                raise Refused("Graph exceeds the reference limit.")

    if readiness.inventory(root) != entries:
        raise Refused("Bundle changed while reading the graph.")
    readiness.require_idle(root)
    writer.check_authority(root, successor)

    # One arrow per ordered pair. Keep all the evidence for its direction.
    links = []
    for (source, target), via in pairs.items():
        if target in nodes:
            links.append({"source": nodes[source]["id"], "target": nodes[target]["id"], "via": sorted(via)})
        elif target not in entries:
            node = nodes[source]
            node["missing"] = node.get("missing", 0) + 1
    result = {"nodes": list(nodes.values()), "links": links, "skipped": skipped}
    if archive is not None:
        archive.extend(result, identities, citations)
        if len(result["links"]) > MAX_REFERENCES:
            raise Refused("Graph exceeds the reference limit.")
    return result
