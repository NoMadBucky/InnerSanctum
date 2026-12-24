"""Read-only checks for the two Synology mounts inside the Linux guest."""

import argparse
import ctypes
import json
import os
from pathlib import Path
import re
import stat
import struct
import sys


ROOT = Path("/srv/photos")
ROLES = {"library": "ro", "service": "rw"}
SNAPSHOT = Path("/run/studio-photos/mounts")
MIN_FREE_BYTES = 1024 ** 3  # Pilot emergency reserve per writable filesystem


class Stop(Exception):
    pass


def require(condition, message):
    if not condition:
        raise Stop(message)


def check_mounts(info, expected):
    """Reject local fallbacks, overlapping mounts and unexpected SMB sessions."""
    require(isinstance(expected, dict) and expected.keys() == ROLES.keys(), "Invalid mount record")
    sources, identities = set(), set()
    for role in ROLES:
        record = expected[role]
        require(isinstance(record, dict) and record.keys() == {"source", "id"}, "Invalid share record")
        source, identity = record["source"], record["id"]
        require(isinstance(source, str) and re.fullmatch(r"//[\w.-]+/[\w-]+", source, re.ASCII),
                "Invalid SMB source")
        require(isinstance(identity, str) and re.fullmatch(r"[0-9a-f]{32}", identity),
                "Invalid volume identity")
        sources.add(source.casefold())
        identities.add(identity)
    require(len(sources) == len(identities) == 2, "Shares and identities must be distinct")
    require(len({s.split("/")[2] for s in sources}) == 1, "Expected one NAS")

    found = {}
    accounts = set()
    for line in info.splitlines():
        left, right = line.split(" - ", 1)
        mount_id, _, device, root, target, flags, *_ = left.split()
        fs, source, options = right.split()
        if target == "/":
            require(fs == "ext4" and "rw" in flags.split(",") and "rw" in options.split(","),
                    "Expected a writable local Ubuntu ext4 root")
            found["root"] = (mount_id, device)
        if target != "/srv" and target != str(ROOT) and not target.startswith(f"{ROOT}/"):
            continue
        role = Path(target).name
        require(role in ROLES and target == str(ROOT / role) and role not in found,
                "Unexpected mount in the photo tree")
        require(root == "/" and fs == "cifs" and source == expected[role]["source"],
                f"Unexpected {role} share")
        vfs, smb = set(flags.split(",")), set(options.split(","))
        access = {"ro", "rw"}
        # Linux can mount a read-only CIFS view of a writable superblock.
        # The per-mount flags govern this path; neither field proves NAS ACLs.
        require(vfs & access == {ROLES[role]} and len(smb & access) == 1
                and (role == "library" or "rw" in smb), f"Wrong {role} access")
        require({"noexec", "nosuid", "nodev"} <= vfs, f"Unsafe {role} mount")
        require({"vers=3.1.1", "seal", "cache=none", "nosharesock", "nodfs", "actimeo=0"} <= smb,
                f"Unexpected {role} SMB options")
        users = [flag.removeprefix("username=") for flag in smb if flag.startswith("username=")]
        require(len(users) == 1 and users[0] and "multiuser" not in smb, f"Unexpected {role} account")
        accounts.add(users[0].casefold())
        found[role] = (mount_id, device)
    require(len({device for _, device in found.values()}) == 3, "Missing or overlapping filesystems")
    require(len(accounts) == 2, "Expected separate SMB accounts")
    return found


def mount_instance(path):
    """A Linux 6.8+ mount ID that cannot be recycled during this boot."""
    # linux/stat.h: struct statx is 256 bytes, with stx_mask at 0 and
    # stx_mnt_id at 0x90. Python 3.12 has no os.statx wrapper.
    unique = 0x4000  # STATX_MNT_ID_UNIQUE
    result = ctypes.create_string_buffer(256)
    statx = getattr(ctypes.CDLL(None), "statx", None)
    require(statx is not None and statx(-100, os.fsencode(path), 0, unique, result) == 0
            and struct.unpack_from("=I", result)[0] & unique, "Unique mount ID unavailable")
    return struct.unpack_from("=Q", result, 0x90)[0]


def read_mounts(expected):
    # A quick unmount/remount can reuse both the mountinfo ID and device.
    # Sample the unique IDs around the mount table and directory checks.
    instances = {role: mount_instance(ROOT / role) for role in ROLES}
    mounts = check_mounts(Path("/proc/self/mountinfo").read_text(), expected)
    return mounts, instances


def matches_file(path, content):
    with os.fdopen(os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK), "rb") as f:
        return stat.S_ISREG(os.fstat(f.fileno()).st_mode) and f.read(len(content) + 1) == content


def check_directories(root, expected, initial):
    folders = {}
    for relative in ("library", "library/Originals", "library/Viewing",
                     "service", "service/Immich", "local", "local/cache", "local/queue", "local/postgres"):
        path = root / relative
        require(path.resolve(strict=True) == path, "Redirected directory")
        info = path.stat()
        require(stat.S_ISDIR(info.st_mode), "Missing directory")
        folders[relative] = (info.st_dev, info.st_ino)
    for role in ROLES:
        marker = root / role / ".studio-photos-id"
        # These are operator-supplied share IDs outside every container mount.
        # Never create them on the fly or substitute Immich's own .immich files.
        require(matches_file(marker, (expected[role]["id"] + "\n").encode("ascii")),
                f"Wrong {role} volume identity")
    for name in ("Originals", "Viewing"):
        with os.scandir(root / "library" / name) as entries:
            require(any(not e.name.startswith(".") and e.name not in {"@eaDir", "#recycle"}
                        and (e.is_file(follow_symlinks=False) or e.is_dir(follow_symlinks=False))
                        for e in entries), f"Empty {name} directory")

    data = root / "service/Immich"
    postgres = root / "local/postgres"
    if initial:
        for folder in (data, postgres, root / "local/queue", root / "local/cache"):
            require(not any(folder.iterdir()), "Initialization requires empty storage")
        return folders
    version = postgres / "19/docker/PG_VERSION"
    require(version.resolve(strict=True) == version and matches_file(version, b"19\n"),
            "Expected an existing PostgreSQL 19 cluster")
    for folder in ("upload", "library", "thumbs", "encoded-video", "profile", "backups"):
        marker = data / folder / ".immich"
        require(marker.resolve(strict=True) == marker and marker.is_file(), "Missing Immich storage marker")
    return folders


def check_space(root):
    # The SMB server can impose additional quotas; this checks reported space only.
    for relative in ("service/Immich", "local"):
        usage = os.statvfs(root / relative)
        require(usage.f_bavail * usage.f_frsize >= MIN_FREE_BYTES, f"Low space on {relative}")


def verify_session(mounts, folders, snapshot, remember):
    # Container bind mounts can retain the old directory after a remount.
    # Remember identities only on the guest's private systemd runtime volume.
    state = json.dumps([mounts, folders], sort_keys=True)
    if remember:
        snapshot.write_text(state)
    else:
        require(snapshot.read_text() == state, "Storage changed since startup")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--initial", action="store_true", help="check empty storage before first setup only")
    mode.add_argument("--remember", action="store_true", help="systemd only: record startup mount identities")
    mode.add_argument("--running", action="store_true", help="also compare with the running service")
    args = parser.parse_args()
    try:
        expected = json.loads(Path("/etc/studio-photos/mounts.json").read_text())
        before = read_mounts(expected)
        folders = check_directories(ROOT, expected, args.initial)
        check_space(ROOT)
        require(read_mounts(expected) == before, "Mounts changed during check")
        if args.remember or args.running:
            verify_session(before, folders, SNAPSHOT, args.remember)
    except Stop as error:
        sys.exit(f"Studio photos unavailable: {error}")
    except (OSError, ValueError, RuntimeError):
        sys.exit("Studio photos unavailable: check configuration, volumes and access")


if __name__ == "__main__":
    main()
