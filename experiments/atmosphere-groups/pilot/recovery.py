# /// script
# requires-python = ">=3.12"
# dependencies = ["tink==1.16.1", "keyring==25.7.0"]
# ///
"""One cold snapshot of the Mac pilot, or a restore into isolated RAM only."""

import argparse
import base64
import hashlib
import json
import os
import re
import secrets
import signal
import subprocess as sp
import tempfile
from datetime import UTC, datetime
from pathlib import Path
from urllib.request import Request, urlopen

import tink
from tink import secret_key_access, streaming_aead

HERE = Path(__file__).resolve().parent
PILOT = Path.home() / "Library/Application Support/InnerSanctum/Atmosphere Pilot"
BACKUPS = PILOT / "Backups"
SERVICE = "lounge-atgrp recovery"
VOLUMES = ("personal", "groups", "identity")
SERVICES = ("pds", "groups", "console", "gateway", "tunnel")
RUN = [
    "docker", "run", "--rm", "--pull=never", "--network=none", "--read-only",
    "--log-driver=none", "--security-opt=no-new-privileges", "--user=0",
]
IMAGE = "lounge-atgrp-pds:0.7.2"
TAR = ["--format=gnu", "--numeric-owner", "--sort=name", "-cf", "-", *VOLUMES, "tunnel.json", "plc.json"]
LIMIT = 256 * 1024 * 1024
streaming_aead.register()


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def new_key():
    template = streaming_aead.streaming_aead_key_templates.AES256_GCM_HKDF_1MB
    handle = tink.new_keyset_handle(template)
    raw = tink.proto_keyset_format.serialize(handle, secret_key_access.TOKEN)
    return base64.b64encode(raw).decode("ascii")


def cipher(key):
    raw = base64.b64decode(key, validate=True)
    handle = tink.proto_keyset_format.parse(raw, secret_key_access.TOKEN)
    return handle.primitive(streaming_aead.StreamingAead)


def context(name):
    return f"lounge-atgrp/volumes/v1/{name}".encode()


def copy(source, destination=None):
    digest = hashlib.sha384()
    size = 0
    while chunk := source.read(1024 * 1024):
        size += len(chunk)
        require(size <= LIMIT, "Snapshot exceeds the pilot's 256 MiB restore limit")
        digest.update(chunk)
        if destination is not None:
            destination.write(chunk)
    return digest.hexdigest()


def capture(path, name, key, inputs, image):
    mounts = []
    for label, source in inputs.items():
        kind = "bind" if isinstance(source, Path) else "volume,volume-nocopy"
        mounts += ["--mount", f"type={kind},source={source},target=/snapshot/{label},readonly"]
    command = [*RUN, *mounts, "-w", "/snapshot", image, "timeout", "45", "tar", *TAR]
    with path.open("xb") as file, sp.Popen(command, stdout=sp.PIPE) as tar:
        with tar.stdout, cipher(key).new_encrypting_stream(file, context(name)) as encrypted:
            digest = copy(tar.stdout, encrypted)
        require(tar.wait() == 0, "Snapshot tar failed")
    with path.open("rb") as file:
        os.fsync(file.fileno())
    return digest


def authenticate(path, name, key):
    with path.open("rb") as file, cipher(key).new_decrypting_stream(file, context(name)) as plain:
        return copy(plain)


def verify(path, name, key, expected=None):
    # Authenticate through EOF before giving tar any plaintext. The second
    # pass also authenticates and the helper hashes the re-created archive.
    digest = authenticate(path, name, key)
    require(expected is None or digest == expected, "Snapshot differs from source")
    command = [
        *RUN, "-i", "--tmpfs", "/restore:rw,noexec,nosuid,nodev,mode=0700,size=320m",
        "--mount", f"type=bind,source={HERE / 'verify.mjs'},target=/home/node/verify.mjs,readonly",
        IMAGE, "node", "verify.mjs", digest, *TAR,
    ]
    with path.open("rb") as file, cipher(key).new_decrypting_stream(file, context(name)) as plain:
        with sp.Popen(command, stdin=sp.PIPE) as helper:
            with helper.stdin:
                require(copy(plain, helper.stdin) == digest, "Archive changed during verification")
            require(helper.wait(timeout=60) == 0, "Offline restore failed")


def rehearse(work):
    # Only fictional identities, no Keychain or production volumes.
    sp.run([
        *RUN, "-i", "--platform=linux/amd64", "--tmpfs", "/tmp",
        "--mount", f"type=bind,source={work},target=/fixture",
        "innersanctum-atgrp-trial:0.15.0", "node", "--input-type=module", "-",
    ], input=(HERE / "fixture.mjs").read_bytes(), check=True, timeout=120)
    inputs = {part: work / part for part in (*VOLUMES, "tunnel.json", "plc.json")}
    path = work / "trial.tink"
    key = new_key()
    digest = capture(path, path.name, key, inputs, IMAGE)
    verify(path, path.name, key, digest)
    original = path.read_bytes()
    for case, data, candidate in [
        ("wrong key", original, new_key()),
        ("truncation", original[:-1], key),
        ("tampering", original[:100] + bytes([original[100] ^ 1]) + original[101:], key),
    ]:
        path.write_bytes(data)
        try:
            authenticate(path, path.name, candidate)
        except tink.TinkError:
            print(f"Rejected {case}.")
        else:
            raise RuntimeError(f"Accepted {case}")


def public_directory(work):
    def get(url):
        request = Request(url, headers={"User-Agent": "lounge-atgrp-recovery/1.0"})
        with urlopen(request, timeout=10) as response:
            require(response.url == url, "Unexpected identity redirect")
            return response.read(65536)

    service = json.loads(get("https://reading.lounge.fyi/.well-known/did.json"))
    require(service["id"] == "did:web:reading.lounge.fyi", "Unexpected Groups service")
    records = {"service": service}
    for label, endpoint in [("reader", "pds"), ("reading", "reading")]:
        host = f"{label}.lounge.fyi"
        did = get(f"https://{host}/.well-known/atproto-did").decode().strip()
        require(re.fullmatch(r"did:plc:[a-z2-7]{24}", did), "Invalid handle proof")
        doc = json.loads(get(f"https://plc.directory/{did}/data"))
        require(doc["did"] == did and f"at://{host}" in doc["alsoKnownAs"], "PLC handle mismatch")
        require(doc["services"]["atproto_pds"]["endpoint"] == f"https://{endpoint}.lounge.fyi", "PLC endpoint mismatch")
        records[label] = doc
    path = work / "plc.json"
    path.write_text(json.dumps(records))
    return path


def pilot_containers(status):
    names = [f"lounge-atgrp-{service}-1" for service in SERVICES]
    containers = json.loads(sp.check_output(["docker", "inspect", *names], timeout=10))
    for service, info in zip(SERVICES, containers, strict=True):
        labels = info["Config"]["Labels"]
        require(labels["com.docker.compose.project"] == "lounge-atgrp"
                and labels["com.docker.compose.service"] == service, "Unexpected pilot service")
        require(info["State"]["Status"] == status, f"{service} is not {status}")
        if status == "running" and service != "tunnel":
            require(info["State"]["Health"]["Status"] == "healthy", f"{service} unhealthy")
    mounts = {(s, m["Destination"]): m.get("Name") or m["Source"]
              for s, c in zip(SERVICES, containers) for m in c["Mounts"]}
    require(mounts["pds", "/data"] == "lounge-atgrp_personal"
            and mounts["pds", "/identity"] == "lounge-atgrp_identity"
            and mounts["groups", "/data"] == "lounge-atgrp_groups", "Unexpected pilot volume")
    require(mounts["tunnel", "/run/tunnel.json"] == str(PILOT / "tunnel.json"), "Unexpected tunnel")
    return [c["Id"] for c in containers], containers[0]["Image"]


def backup(work, vault):
    before = pilot_containers("running")
    image = before[1]
    require(sp.check_output(["docker", "image", "inspect", IMAGE, "--format", "{{.Id}}"],
                            text=True).strip() == image, "Local image differs from running PDS")
    inputs = {v: f"lounge-atgrp_{v}" for v in VOLUMES}
    inputs.update({"plc.json": public_directory(work), "tunnel.json": PILOT / "tunnel.json"})
    name = f"{datetime.now(UTC):%Y%m%dT%H%M%SZ}-{secrets.token_hex(8)}.tink"
    BACKUPS.mkdir(mode=0o700, exist_ok=True)
    require(not BACKUPS.is_symlink() and not BACKUPS.stat().st_mode & 0o077,
            "Backup directory must be private")
    path = BACKUPS / name
    partial = BACKUPS / f".{name}.partial"
    require(not path.exists() and not partial.exists() and vault.get_password(SERVICE, name) is None,
            "Backup already exists")
    key = new_key()
    vault.set_password(SERVICE, name, key)
    try:
        require(vault.get_password(SERVICE, name) == key, "Keychain round trip failed")
        try:
            sp.run(["sh", "pilot.sh", "stop", *SERVICES], cwd=HERE, check=True, timeout=120)
            require(pilot_containers("exited") == before, "Container change")
            for volume in VOLUMES:
                users = sp.check_output(["docker", "ps", "-q", "--filter", f"volume={inputs[volume]}"], timeout=10)
                require(not users, "Volume still in use")
            digest = capture(partial, name, key, inputs, image)
        finally:
            # Always restart the original containers, never build or provision.
            sp.run(["sh", "pilot.sh", "start", "--wait", "--wait-timeout", "90", *SERVICES],
                   cwd=HERE, check=True, timeout=120)
        require(pilot_containers("running") == before, "Original containers did not resume")
        verify(partial, name, vault.get_password(SERVICE, name), digest)
        os.link(partial, path)
    finally:
        partial.unlink(missing_ok=True)
        if not path.exists():
            vault.delete_password(SERVICE, name)
    print(f"Verified encrypted backup: {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    commands.add_parser("rehearse")
    commands.add_parser("backup")
    commands.add_parser("verify").add_argument("archive", type=Path)
    args = parser.parse_args()
    os.umask(0o077)
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    local = json.loads(sp.check_output(["docker", "context", "inspect"]))[0]["Endpoints"]["docker"]["Host"]
    require(local.startswith("unix:") and not os.environ.get("DOCKER_HOST"), "Use local Docker Desktop")
    if args.action != "rehearse":
        from keyring.backends.macOS import Keyring
        vault = Keyring()
        require(not vault.keychain, "Use the default local macOS Keychain")
        if args.action == "verify":
            name = args.archive.name
            require(re.fullmatch(r"\d{8}T\d{6}Z-[a-f0-9]{16}\.tink", name), "Use the original archive name")
            key = vault.get_password(SERVICE, name)
            require(key is not None, "No matching Keychain item")
            verify(args.archive, name, key)
            return
    temp = Path(tempfile.gettempdir()) / "opencode"
    with tempfile.TemporaryDirectory(dir=temp if temp.is_dir() else None) as folder:
        if args.action == "rehearse":
            rehearse(Path(folder))
        else:
            backup(Path(folder), vault)


if __name__ == "__main__":
    main()
