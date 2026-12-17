"""Run two- or four-guest UI tests against a local game server."""

import argparse
from contextlib import ExitStack
import plistlib
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote


class Invitation(BaseHTTPRequestHandler):
    """Hand off just one code, like a player reading it to a friend."""

    ready = threading.Event()
    code = b""

    def do_GET(self):
        if self.path != "/":
            Invitation.code = unquote(self.path[1:]).encode()
            self.ready.set()
        if not self.ready.wait(timeout=40):
            self.send_error(408)
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(self.code)

    def log_message(self, *args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("xctestrun", type=Path)
    parser.add_argument("phone", help="iPhone simulator UDID")
    parser.add_argument("tablet", help="iPad simulator UDID")
    parser.add_argument("--group", nargs=2, metavar=("THIRD", "FOURTH"),
                        help="Two more simulator UDIDs for the four-player Long Play test")
    parser.add_argument("--port", type=int, default=8787, help="Local game server port")
    args = parser.parse_args()
    devices = [args.phone, args.tablet] + (args.group or [])
    if len(set(devices)) != len(devices):
        parser.error("Each seat needs its own simulator")
    method = "testFourGuests" if args.group else "testPairedGuests"
    # Preserve Xcode's __TESTROOT__ relative paths.
    with ThreadingHTTPServer(("127.0.0.1", 0), Invitation) as relay, ExitStack() as stack:
        threading.Thread(target=relay.serve_forever, daemon=True).start()
        tests = []
        for name, device in zip(["Ada", "Ben", "Cam", "Dee"], devices):
            run = stack.enter_context(tempfile.NamedTemporaryFile(dir=args.xctestrun.parent, suffix=".xctestrun"))
            config = plistlib.loads(args.xctestrun.read_bytes())
            target = config["MilestonesUITests"]
            target["EnvironmentVariables"]["MILESTONES_PAIR"] = f"http://127.0.0.1:{relay.server_port}/"
            target["EnvironmentVariables"]["MILESTONES_GUEST"] = name
            target.setdefault("UITargetAppEnvironmentVariables", {})["MILESTONES_SERVER_PORT"] = str(args.port)
            plistlib.dump(config, run)
            run.flush()
            tests.append(subprocess.Popen([
                "xcodebuild", "test-without-building", "-xctestrun", run.name,
                "-destination", f"platform=iOS Simulator,id={device}",
                "-parallel-testing-enabled", "NO",
                f"-only-testing:MilestonesUITests/GuestTests/{method}",
            ]))
        results = [test.wait() for test in tests]
        relay.shutdown()
        return max(results)


if __name__ == "__main__":
    raise SystemExit(main())
