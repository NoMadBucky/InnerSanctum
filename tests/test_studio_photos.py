"""Offline deployment checks. No Docker daemon, VM, mounts or personal media."""

import json
from pathlib import Path
import re
import runpy
from types import SimpleNamespace

import pytest
from ruamel.yaml import YAML


KIT = Path(__file__).resolve().parents[1] / "workspace/immich"
guard = SimpleNamespace(**runpy.run_path(str(KIT / "check_storage.py")))


def test_vm_shares_no_mac_folders_or_docker_socket():
    vm = YAML(typ="safe").load(KIT / "studio.yaml")
    assert (vm["arch"], vm["vmType"]) == ("aarch64", "vz")
    assert len(vm["images"]) == 1 and re.fullmatch("sha256:[a-f0-9]{64}", vm["images"][0]["digest"])
    assert not vm.get("base") and not vm["mounts"] and not vm.get("networks")
    assert not vm["ssh"]["forwardAgent"] and not vm["ssh"]["loadDotSSHPubKeys"]
    assert not vm["networkOpts"]["hostLoopback"] and not vm["propagateProxyEnv"]
    assert vm["portForwards"] == [
        {"guestIP": "127.0.0.1", "guestPort": 2283, "hostIP": "127.0.0.1", "hostPort": 12283, "proto": "tcp"},
        {"guestIP": "0.0.0.0", "guestIPMustBeZero": False, "proto": "any", "ignore": True},
    ]


def test_public_rehearsal_manifest_covers_only_the_reviewed_files():
    entries = (KIT / "public.sha256").read_text().splitlines()
    paths = set()
    for line in entries:
        digest, name = line.split("  ")
        assert re.fullmatch(r"[a-f0-9]{64}", digest)
        paths.add(name)
    canon = {f"EOS-5D-IV{suffix}.CR2" for suffix in ("", "-DualPixel", "-Multiple", "-mRAW", "-sRAW")}
    inputs = canon | {"Apple.DNG", "Glacier.heic", "alpine-flowers.webp",
                      "bluebird.webp", "winter-sunset.webp", "gibbon-river.mp4"}
    assert len(entries) == len(paths) == 16
    assert paths == {f"Originals/{name}" for name in inputs} | {f"Viewing/{name}-edit.jpg" for name in canon}


def test_docker_persists_media_on_nas_and_working_state_on_studio():
    stack = YAML(typ="safe").load(KIT / "stack.yaml")
    services = stack["services"]
    assert set(services) == {"database", "redis", "immich-server"}
    assert stack["networks"]["backend"]["internal"] is True
    assert stack["secrets"] == {"db_password": {"file": "/etc/studio-photos/db-password"}}
    mounts = {}
    for name, service in services.items():
        assert service["platform"] == "linux/arm64"
        assert re.search("@sha256:[0-9a-f]{64}$", service["image"])
        assert service["restart"] == "no" and not service.get("privileged")
        assert "env_file" not in service and "network_mode" not in service
        assert "DB_PASSWORD" not in service.get("environment", {})
        assert "POSTGRES_PASSWORD" not in service.get("environment", {})
        if name == "immich-server":
            assert service["ports"] == ["127.0.0.1:2283:2283"]
            assert service["environment"]["DB_PASSWORD_FILE"] == "/run/secrets/db_password"
            assert service["environment"]["IMMICH_ALLOW_EXTERNAL_PLUGINS"] == "false"
            assert service["depends_on"] == {
                "database": {"condition": "service_healthy"},
                "redis": {"condition": "service_healthy"},
            }
            assert service["environment"]["IMMICH_CONFIG_FILE"] == "/etc/immich.json"
            assert service["environment"]["IMMICH_MEDIA_LOCATION"] == "/data"
            assert service["environment"]["IMMICH_ALLOW_SETUP"] == "false"
            assert "IMMICH_IGNORE_MOUNT_CHECK_ERRORS" not in service["environment"]
        else:
            assert service["networks"] == ["backend"] and "ports" not in service
        if name == "database":
            assert service["environment"]["POSTGRES_PASSWORD_FILE"] == "/run/secrets/db_password"
            assert service["environment"]["POSTGRES_INITDB_ARGS"] == "--data-checksums"
        for volume in service["volumes"]:
            assert volume["type"] == "bind" and volume["bind"]["create_host_path"] is False
            mounts[name, volume["target"]] = volume["source"], volume.get("read_only", False)
    assert mounts == {
        ("immich-server", "/external/originals"): ("/srv/photos/library/Originals", True),
        ("immich-server", "/external/edits"): ("/srv/photos/library/Viewing", True),
        ("immich-server", "/data"): ("/srv/photos/service/Immich", False),
        ("immich-server", "/cache"): ("/srv/photos/local/cache", False),
        ("immich-server", "/etc/immich.json"): ("./settings.json", True),
        ("redis", "/data"): ("/srv/photos/local/queue", False),
        ("database", "/var/lib/postgresql"): ("/srv/photos/local/postgres", False),
    }


def test_scans_and_analysis_are_opt_in():
    config = json.loads((KIT / "settings.json").read_text())
    for key in ("scan", "watch"):
        assert config["library"][key]["enabled"] is False
    for key in ("missingFiles", "untrackedFiles", "checksumFiles"):
        assert config["integrityChecks"][key]["enabled"] is False
    for key in ("machineLearning", "map", "reverseGeocoding", "newVersionCheck", "oauth"):
        assert config[key]["enabled"] is False
    assert config["metadata"]["faces"]["import"] is False
    assert config["server"]["publicUsers"] is False


def test_startup_checks_precede_compose_and_cannot_enable_setup():
    setup = YAML(typ="safe").load(KIT / "first-run.yaml")
    assert setup == {"services": {"immich-server": {"environment": {"IMMICH_ALLOW_SETUP": "true"}}}}
    unit = (KIT / "studio-photos.service").read_text()
    assert "Requisite=srv-photos-library.mount srv-photos-service.mount" in unit
    assert "StopPropagatedFrom=srv-photos-library.mount srv-photos-service.mount" in unit
    assert "BindsTo=docker.service studio-photos-check.timer" in unit
    assert re.search(r"^ExecCondition=.*check_storage.py --remember$", unit, re.M)
    assert "-f stack.yaml up --no-build --pull never --abort-on-container-exit" in unit
    assert "first-run" not in unit and "--initial" not in unit
    monitor = (KIT / "studio-photos-check.service").read_text()
    assert "check_storage.py --running" in monitor and "stop studio-photos.service" in monitor


MOUNTS = """1 0 8:1 / / rw,relatime - ext4 /dev/vda1 rw
2 1 0:13 / /srv/photos/library ro,nosuid,nodev,noexec shared:3 - cifs //nas.test/Album rw,vers=3.1.1,cache=none,seal,nosharesock,nodfs,actimeo=0,username=reader
3 1 0:14 / /srv/photos/service rw,nosuid,nodev,noexec - cifs //nas.test/Gallery rw,vers=3.1.1,cache=none,seal,nosharesock,nodfs,actimeo=0,username=writer
"""
EXPECTED = {
    "library": {"source": "//nas.test/Album", "id": "1" * 32},
    "service": {"source": "//nas.test/Gallery", "id": "2" * 32},
}


def test_changed_mountinfo_id_is_detected():
    before = guard.check_mounts(MOUNTS, EXPECTED)
    after = guard.check_mounts(MOUNTS.replace("2 1 0:13", "5 1 0:13"), EXPECTED)
    assert before != after


def test_recycled_mountinfo_ids_cannot_mask_a_replacement(tmp_path, monkeypatch):
    ids = {"library": 2**32 + 1, "service": 2**32 + 2}
    with monkeypatch.context() as patch:
        patch.setattr(Path, "read_text", lambda self: MOUNTS)
        patch.setitem(guard.read_mounts.__globals__, "mount_instance", lambda path: ids[path.name])
        before = guard.read_mounts(EXPECTED)
        ids["library"] += 2
        after = guard.read_mounts(EXPECTED)
    assert before[0] == after[0] and before[1] != after[1]
    snapshot = tmp_path / "mounts"
    guard.verify_session(before, {}, snapshot, True)
    with pytest.raises(guard.Stop, match="Storage changed"):
        guard.verify_session(after, {}, snapshot, False)


def test_statx_requires_the_extended_mount_id(monkeypatch):
    def statx(fd, path, flags, mask, result):
        assert mask == 0x4000
        guard.struct.pack_into("=I", result, 0, returned)
        guard.struct.pack_into("=Q", result, 0x90, 2**32 + 7)
        return 0

    monkeypatch.setattr(guard.ctypes, "CDLL", lambda _: SimpleNamespace(statx=statx))
    returned = 0x1000
    with pytest.raises(guard.Stop, match="Unique mount ID unavailable"):
        guard.mount_instance(guard.ROOT / "library")
    returned = 0x4000
    assert guard.mount_instance(guard.ROOT / "library") == 2**32 + 7


def test_read_only_cifs_view_accepts_either_superblock_mode():
    # The Ubuntu guest reported ro before the separator and rw after it.
    assert guard.check_mounts(MOUNTS, EXPECTED) == guard.check_mounts(
        MOUNTS.replace("Album rw,", "Album ro,"), EXPECTED)


def test_running_service_must_keep_startup_mount_and_directory_identities(tmp_path):
    snapshot = tmp_path / "mounts"
    mounts = guard.check_mounts(MOUNTS, EXPECTED)
    paths = {"library/Originals": (13, 123)}
    guard.verify_session(mounts, paths, snapshot, True)
    guard.verify_session(mounts, paths, snapshot, False)
    with pytest.raises(guard.Stop):
        guard.verify_session(mounts, {"library/Originals": (13, 124)}, snapshot, False)
    with pytest.raises(guard.Stop):
        guard.verify_session({**mounts, "library": ("4", "0:13")}, paths, snapshot, False)
    guard.verify_session(mounts, paths, snapshot, False)


@pytest.mark.parametrize(("old", "new"), [
    ("0:14", "0:13"), ("library ro,", "library rw,"), ("Gallery rw,", "Gallery ro,"),
    ("//nas.test/Album", "//nas.test/Other"), ("//nas.test/Gallery", "//other.test/Gallery"),
    ("cifs", "nfs"), ("ext4", "virtiofs"), ("cache=none", "cache=loose"),
    ("Album rw,", "Album ro,rw,"), ("service rw,", "service ro,"),
    (",nosharesock", ""), (",nodfs", ""), ("actimeo=0", "actimeo=10"),
    ("username=writer", "username=READER"), (",username=reader", ""), (",seal", ",seal,multiuser"),
    ("/dev/vda1 rw", "/dev/vda1 ro"), ("/ / rw", "/ / ro"),
    (",seal", ""), (",noexec", ""), ("/srv/photos/service", "/mnt/missing"),
    ("/srv/photos/library", "/srv/photos/local/postgres"), ("0:13 / ", "0:13 /subdir "),
    ("", "4 2 0:16 / /srv/photos/library/Originals rw - ext4 /dev/vdb rw\n"),
])
def test_wrong_or_missing_mount_stops_startup(old, new):
    with pytest.raises(guard.Stop):
        guard.check_mounts(MOUNTS.replace(old, new, 1), EXPECTED)


@pytest.fixture
def shares(tmp_path):
    root = tmp_path.resolve()
    for path in ("library/Originals", "library/Viewing", "service/Immich",
                 "local/cache", "local/queue", "local/postgres"):
        (root / path).mkdir(parents=True)
    for role, record in EXPECTED.items():
        (root / role / ".studio-photos-id").write_text(record["id"] + "\n")
    (root / "library/Originals/camera.CR2").touch()
    (root / "library/Viewing/edit.jpg").touch()
    return root


def test_initial_storage_cannot_be_used_as_an_existing_library_or_vice_versa(shares):
    guard.check_directories(shares, EXPECTED, initial=True)
    with pytest.raises((guard.Stop, OSError)):
        guard.check_directories(shares, EXPECTED, initial=False)
    version = shares / "local/postgres/19/docker/PG_VERSION"
    version.parent.mkdir(parents=True)
    version.write_text("19\n")
    for folder in ("upload", "library", "thumbs", "encoded-video", "profile", "backups"):
        marker = shares / "service/Immich" / folder / ".immich"
        marker.parent.mkdir()
        marker.touch()
    guard.check_directories(shares, EXPECTED, initial=False)
    with pytest.raises(guard.Stop):
        guard.check_directories(shares, EXPECTED, initial=True)
    marker.unlink()
    with pytest.raises((guard.Stop, OSError)):
        guard.check_directories(shares, EXPECTED, initial=False)
    assert not marker.exists()


def test_wrong_identity_is_refused(shares):
    marker = shares / "service/.studio-photos-id"
    marker.write_text(EXPECTED["library"]["id"] + "\n")
    with pytest.raises(guard.Stop):
        guard.check_directories(shares, EXPECTED, initial=True)


def test_nas_metadata_and_symlinks_alone_do_not_count_as_a_library(shares):
    viewing = shares / "library/Viewing"
    (viewing / "edit.jpg").unlink()
    (viewing / ".DS_Store").touch()
    (viewing / "@eaDir").mkdir()
    (viewing / "#recycle").mkdir()
    (viewing / "other").symlink_to(shares / "library/Originals")
    with pytest.raises(guard.Stop, match="Empty Viewing"):
        guard.check_directories(shares, EXPECTED, initial=True)


@pytest.mark.parametrize("low", ["service/Immich", "local"])
def test_monitor_checks_space_on_both_writable_filesystems(shares, monkeypatch, low):
    available = {"service/Immich": 262144, "local": 262144}

    def usage(path):
        return SimpleNamespace(f_bavail=available[str(path.relative_to(shares))], f_frsize=4096)

    monkeypatch.setattr(guard.os, "statvfs", usage)
    guard.check_space(shares)
    available[low] -= 1
    with pytest.raises(guard.Stop, match="Low space"):
        guard.check_space(shares)


def test_empty_and_redirected_directories_are_refused(shares):
    (shares / "library/Originals/camera.CR2").unlink()
    with pytest.raises(guard.Stop):
        guard.check_directories(shares, EXPECTED, initial=True)
    (shares / "library/Originals").rmdir()
    (shares / "library/Originals").symlink_to(shares / "service/Immich")
    with pytest.raises(guard.Stop):
        guard.check_directories(shares, EXPECTED, initial=True)
