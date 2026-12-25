"""Local metadata walk and descriptor-relative reads for the Mac workspace.

The parent supplies the approved roots and, on preview, a path and identity
from its own snapshot. Node's Stats omits macOS hidden and dataless flags.
Run with the system Python in isolated mode, without site packages or pyc.
"""

import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import unicodedata
import zipfile
from contextlib import contextmanager
from pathlib import Path
from xml.etree import ElementTree


HIDDEN_OR_DATALESS = 0x00008000 | 0x40000000  # UF_HIDDEN, SF_DATALESS
READ = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
DIRECTORY = READ | os.O_DIRECTORY
IGNORE = {
    "library", "system", "applications", "caches", "cache", "tmp", "temp",
    "node_modules", "vendor", "venv", "env", "__pycache__", "deriveddata",
    "build", "dist", "target", "coverage", "pods", "xcuserdata", "checkouts",
    "index.noindex", "modulecache.noindex", "logs", "keychains", "private",
    "synologydrive", "onedrive", "dropbox", "google drive", "icloud drive",
    "cloudstorage", "mobile documents", "time machine", "backups.backupdb",
    "containers", "databases", "cookies", "login data", "local state", "session storage",
    "local storage", "browser data", "web data", "indexeddb", "leveldb", "ssh", "gnupg",
}
SENSITIVE = re.compile(
    r"(?:^|[\W_])(?:okf|sourcefiles|synologydrive|backups?|migration[-_ ]?cop(?:y|ies)|"
    r"credentials?|secrets?|access[-_ ]?tokens?|refresh[-_ ]?tokens?|tokens?|passwords?|"
    r"passphrases?|api[-_ ]?keys?|private[-_ ]?keys?|keychains?|auth[-_ ]?keys?|"
    r"id_(?:rsa|dsa|ecdsa|ed25519)|service[-_ ]?accounts?|kubeconfig|netrc|dotenv|"
    r"wallets?|recovery[-_ ]?codes?|env|envrc|authinfo|keypairs?|passkeys?|"
    r"signing[-_ ]?keys?|oauth|client[-_ ]?secrets?|htpasswd|npmrc|pypirc)(?:$|[\W_])"
)
IGNORE_SUFFIX = re.compile(
    r"\.(?:app|appex|photolibrary|photoslibrary|musiclibrary|imovielibrary|fcpbundle|"
    r"vmwarevm|pvm|sparsebundle|backupbundle|bundle|framework|xcarchive|xcresult|"
    r"dsym|noindex|icloud|download|crdownload|part|sqlite\d*|db\d*|mdb|ldb|realm|sql|log|bak|old|dmg|"
    r"pem|p12|p8|pfx|cer|crt|key|keychain-db|kdbx?|jks|keystore|mobileprovision|"
    r"provisionprofile|ovpn|env|xcconfig|plist|ipa|o|a|pcm|pyc|dylib|swiftmodule)"
    r"(?:-(?:wal|shm|journal))?$"
)

# The active gallery checkout contains "passkeys" in its name. Only this
# exact directory and these reviewed assets may cross that name filter.
# Never discover new members by extension, Git state, or importing the site.
GALLERY = "GitHub/BlonienCove-passkeys"
GALLERY_FILES = {
    # views.PHOTOS
    "assets/akbfish.jpg", "assets/beach_fire.jpg", "assets/evans_first_boat.jpg",
    "assets/free-rider.jpg", "assets/frosted_forest.jpg", "assets/ice_rescue.jpg",
    "assets/lesser_scaup.jpg", "assets/loonshake.jpg", "assets/loony.jpg",
    "assets/o-asleep.jpg", "assets/o-awake.jpg", "assets/red_squirrel.jpg",
    "assets/redneck.jpg", "assets/sunset_fishing.jpg", "assets/sunset_rainbow.jpg",
    "assets/swashbuckle.jpg",
    # main.GUIDE_IMAGES and the two signed comparisons (omit the card copies).
    "guide-images/lake-emerald.svg", "guide-images/two-lakes.webp",
    "guide-images/sna-lake.webp", "guide-images/sna-iris.webp",
    "guide-images/sna-meadow.webp", "guide-images/sna-plaque.webp",
    "guide-images/inat-556791770.webp", "guide-images/inat-556792226.webp",
    "guide-images/inat-556793645.webp", "guide-images/inat-556793653.webp",
    "guide-images/inat-556795035.webp", "guide-images/local/comparison-detail.jpg",
    "guide-images/local/comparison-wide.jpg",
    # Artwork, fonts and notices from main.PUBLIC, plus RESEARCH_DOWNLOADS.
    "public/loon.svg", "public/shore.webp", "public/loon.jpg",
    "public/fonts/newsreader-latin-wght-normal.woff2",
    "public/fonts/newsreader-latin-wght-italic.woff2",
    "public/fonts/dm-sans-latin-wght-normal.woff2",
    "public/fonts/newsreader-OFL.txt", "public/fonts/dm-sans-OFL.txt",
    "dnr-995200.csv", "glifwc-995200.csv", "plants-995200.csv", "water-995200.csv",
}
GALLERY_DIRS = {str(parent) for file in GALLERY_FILES for parent in (Path(GALLERY) / file).parents}
GALLERY_PATHS = {f"{GALLERY}/{file}" for file in GALLERY_FILES}
# Barry now holds the reader artwork, including the former poster. The older
# gallery checkout also contains copies and photos outside the published set.
RETIRED = {"GitHub/BlonienCove", "GitHub/MatterKeepCove", "GitHub/InnerSanctum/workspace/posters/cove.webp"}
# Keep fictional captures and local design studies out of the owner's inventory.
SAMPLES = {"GitHub/InnerSanctum/workspace/photo-samples", "GitHub/InnerSanctum/workspace/preview"}


def allowed(name):
    key = unicodedata.normalize("NFKC", name).casefold()
    return (
        bool(key) and not key.startswith((".", "~$")) and key not in IGNORE
        and not any(ord(c) < 32 or 0xD800 <= ord(c) <= 0xDFFF or c in "/\\" for c in key)
        and not SENSITIVE.search(key) and not IGNORE_SUFFIX.search(key)
        and not key.startswith(("okf-", "sourcefiles-", "synologydrive ", "backup-"))
    )


def visible(info, device):
    return info.st_dev == device and not (getattr(info, "st_flags", 0) & HIDDEN_OR_DATALESS)


def checked_info(parent, name, path, device):
    if path in SAMPLES or path in RETIRED or (path != GALLERY and not allowed(name)):
        return None
    gallery = path == GALLERY or path.startswith(GALLERY + "/")
    if gallery and path not in GALLERY_DIRS and path not in GALLERY_PATHS:
        return None
    info = os.stat(name, dir_fd=parent, follow_symlinks=False)
    if gallery and stat.S_ISDIR(info.st_mode) != (path in GALLERY_DIRS):
        return None
    return info if visible(info, device) else None


def stamp(info):
    return f"{info.st_dev}:{info.st_ino}:{info.st_size}:{info.st_ctime_ns}"


@contextmanager
def child(parent, name, info, directory):
    """Pin one path component at a time. Never follow a link at any level."""
    fd = os.open(name, DIRECTORY if directory else READ, dir_fd=parent)
    try:
        actual = os.fstat(fd)
        if not os.path.samestat(info, actual) or not visible(actual, info.st_dev):
            raise ValueError("Object changed")
        if not directory and (stamp(actual) != stamp(info) or actual.st_nlink != 1):
            raise ValueError("File changed")
        yield fd
    finally:
        os.close(fd)


def scan(home, request, device):
    rows, seen, errors = [], set(), {}
    watched = set(request["watch"])

    def walk(parent, folder, name, depth):
        path = f"{folder}/{name}" if folder else name
        if path == GALLERY and path not in watched:
            return
        try:
            info = checked_info(parent, name, path, device)
            if info is None:
                return
            if stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and depth > 0:
                rows.append([path, info.st_size, info.st_mtime_ns // 1000000, stamp(info)])
            elif stat.S_ISDIR(info.st_mode):
                if depth >= 100:
                    raise ValueError("Directory too deep")
                with child(parent, name, info, True) as fd:
                    with os.scandir(fd) as entries:
                        if path in watched:
                            seen.add(path)
                        for entry in entries:
                            walk(fd, path, entry.name, depth + 1)
        except (OSError, ValueError):
            root = path.split("/", 1)[0]
            errors[root] = errors.get(root, 0) + 1

    for root in request["roots"]:
        walk(home, "", root, 0)
    json.dump({"rows": rows, "seen": sorted(seen), "errors": errors}, sys.stdout, separators=(",", ":"))


def office_text(fd):
    # Plain text only. Do not unpack archives, follow links, or run macros.
    parts = re.compile(r"word/document.xml|ppt/slides/slide\d+\.xml|xl/(?:sharedStrings|worksheets/sheet\d+)\.xml")
    output, strings = bytearray(), []
    remaining = 12 * 1024 * 1024

    def append(value, separator="\n"):
        # Repeated Excel shared strings can expand well beyond the XML size.
        if len(output) >= 2_000_000:
            return
        output.extend(value[:2_000_000 - len(output)].encode("utf8"))
        output.extend(separator.encode("utf8"))

    with os.fdopen(os.dup(fd), "rb") as stream, zipfile.ZipFile(stream) as archive:
        for item in sorted(archive.infolist(), key=lambda i: (len(i.filename), i.filename)):
            if not parts.fullmatch(item.filename):
                continue
            remaining -= item.file_size
            if remaining < 0 or item.flag_bits & 1:
                raise ValueError("Document too large or encrypted")
            xml = archive.read(item)
            if b"<!DOCTYPE" in xml.upper() or b"\0" in xml:
                raise ValueError("Unexpected document")
            doc = ElementTree.fromstring(xml)
            if item.filename == "xl/sharedStrings.xml":
                strings = ["".join(si.itertext()) for si in doc.findall("{*}si")]
            elif item.filename.startswith("xl/"):
                for row in doc.iterfind(".//{*}row"):
                    for cell in row.findall("{*}c"):
                        value = cell.findtext("{*}v", "") or "".join(cell.itertext())
                        if cell.get("t") == "s" and value.isdigit() and int(value) < len(strings):
                            value = strings[int(value)]
                        append(value, "\t")
                        if len(output) >= 2_000_000:
                            return output[:2_000_000]
                    if output.endswith(b"\t"):
                        output[-1] = 10
            else:
                for paragraph in doc.iterfind(".//{*}p"):
                    append("".join(node.text or "" for node in paragraph.iterfind(".//{*}t")))
                    if len(output) >= 2_000_000:
                        return output[:2_000_000]
    return output.strip()


def preview(parent, request, device, parts, folder=""):
    name = parts[0]
    path = f"{folder}/{name}" if folder else name
    info = checked_info(parent, name, path, device)
    if info is None:
        raise ValueError("Unavailable")
    if len(parts) > 1:
        with child(parent, name, info, True) as fd:
            return preview(fd, request, device, parts[1:], path)
    mode = request["mode"]
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise ValueError("Not a regular file")
    if mode != "poster" and stamp(info) != request["stamp"]:
        raise ValueError("Stale record")
    if mode == "verify":
        return  # Metadata only. No file open, decoding or content read.
    if info.st_size > request["limit"]:
        raise ValueError("Too large")
    with child(parent, name, info, False) as fd:
        if mode == "office":
            sys.stdout.buffer.write(office_text(fd))
        elif mode in {"pdf", "pdf-text", "image", "poster"}:
            if mode == "poster" or (mode == "image" and request.get("thumbnail")):
                digest = hashlib.sha256()
                remaining = info.st_size
                while remaining:
                    chunk = os.read(fd, min(remaining, 256 * 1024))
                    if not chunk:
                        raise ValueError("Short read")
                    digest.update(chunk)
                    remaining -= len(chunk)
                if mode == "image":
                    sys.stdout.buffer.write(digest.digest())
                    sys.stdout.buffer.flush()
                elif digest.hexdigest() != request["digest"]:
                    raise ValueError("Unreviewed artwork")
                os.lseek(fd, 0, os.SEEK_SET)
            # The renderer gets the already checked descriptor, never a user path.
            subprocess.run(
                ["/usr/bin/swift", str(Path(__file__).with_name("render.swift")), mode, str(request["page"]),
                 "thumbnail" if request.get("thumbnail") else "preview"],
                stdin=fd, check=True, timeout=25, stderr=subprocess.DEVNULL,
            )
        else:
            left = info.st_size
            while left:
                chunk = os.read(fd, min(left, 256 * 1024))
                if not chunk:
                    raise ValueError("Short read")
                sys.stdout.buffer.write(chunk)
                left -= len(chunk)
        if stamp(os.fstat(fd)) != stamp(info):
            raise ValueError("File changed")


def main():
    request = json.load(sys.stdin)
    home = os.open(request["home"], DIRECTORY)
    try:
        device = os.fstat(home).st_dev
        if request["mode"] == "scan":
            scan(home, request, device)
        elif request["mode"] == "verify":
            for record in request["records"]:
                parts = record["path"].split("/")
                if parts[0] not in request["roots"] or len(parts) < 2:
                    raise ValueError("Outside library")
                preview(home, {**record, "mode": "verify"}, device, parts)
        else:
            parts = request["path"].split("/")
            if parts[0] not in request["roots"] or len(parts) < 2:
                raise ValueError("Outside library")
            preview(home, request, device, parts)
    finally:
        os.close(home)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # File paths and document parser errors must not reach service logs.
        sys.exit(1)
