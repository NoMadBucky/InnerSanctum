"""Prepare an owner-approved dashboard index. Never change a source seal or an access grant."""
import argparse
from collections import Counter
from datetime import date
import json
from pathlib import Path
import sys

from . import graph_archive, handover, writer
from .schema import Refused


def prepare(home, checkout, snapshot, source_pin, access, install=None):
    if access not in ("local", "both") or date.fromisoformat(snapshot).isoformat() != snapshot:
        raise Refused("Select a dated archive and its approved audience.")
    base = home / "Family History"
    handover.owned(base, directory=True)
    source = base / f"Knowledge archive - {snapshot}"
    archive = graph_archive.load(source, source_pin, checkout)
    files = graph_archive.index_files(archive, source_pin, access == "local")
    pin = writer.digest(files["SHA256SUMS.txt"])
    if graph_archive.decode_index(source, files["Personal.json"], files["SEALED.json"]) != archive:
        raise Refused("The Personal index differs from the approved records.")
    if install is not None:
        if install != pin:
            raise Refused("The Personal index differs from the reviewed audience or content.")
        container = base / graph_archive.INDEX_DIRECTORY
        container.mkdir(mode=0o700, exist_ok=True)
        handover.owned(container, directory=True)
        root = writer.external_root(container / source.name, checkout, new=True)
        root.mkdir(mode=0o700)
        handover.owned(root, directory=True)
        # No replacement. An interrupted build without its final seal is unreadable.
        for name, content in files.items():
            writer.install(root, root / name, content, absent=True)
        writer.sync_directory(container)
        if graph_archive.load(root, pin, checkout) != archive:
            raise Refused("The independent Personal index failed readback.")
    return {"snapshot": snapshot, "access": access, "sha256": pin, "installed": install is not None,
            "sources": dict(Counter(item["source"] for item in archive.records.values())),
            "links": len({(a, b) for a, b, _ in archive.links}), "possible": archive.possible}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", required=True)
    parser.add_argument("--expect-archive", required=True)
    parser.add_argument("--access", choices=("local", "both"), required=True)
    parser.add_argument("--install", metavar="REVIEWED_INDEX_SHA256", help="Create a new private copy after review")
    args = parser.parse_args(argv)
    try:
        result = prepare(Path.home(), Path(__file__).resolve().parents[2], args.snapshot,
                         args.expect_archive, args.access, args.install)
    except (Refused, OSError, ValueError):
        print("Could not verify or prepare the Personal index. Check the source, audience and destination.",
              file=sys.stderr)
        return 2
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
