"""Run the paired guest UI test against a running simulator game server."""

import argparse
import plistlib
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Invitation(BaseHTTPRequestHandler):
    """Hand off just one code, like a player reading it to a friend."""

    ready = threading.Event()
    code = b""

    def do_GET(self):
        if self.path != "/":
            Invitation.code = self.path[1:].encode()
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
    parser.add_argument("--port", type=int, default=8787, help="Local game server port")
    args = parser.parse_args()
    config = plistlib.loads(args.xctestrun.read_bytes())
    # Preserve Xcode's __TESTROOT__ relative paths.
    with ThreadingHTTPServer(("127.0.0.1", 0), Invitation) as relay, tempfile.NamedTemporaryFile(
        dir=args.xctestrun.parent, suffix=".xctestrun"
    ) as run:
        threading.Thread(target=relay.serve_forever, daemon=True).start()
        config["MilestonesUITests"]["EnvironmentVariables"]["MILESTONES_PAIR"] = (
            f"http://127.0.0.1:{relay.server_port}/"
        )
        config["MilestonesUITests"].setdefault("UITargetAppEnvironmentVariables", {})[
            "MILESTONES_SERVER_PORT"
        ] = str(args.port)
        plistlib.dump(config, run)
        run.flush()
        tests = [
            subprocess.Popen([
                "xcodebuild", "test-without-building", "-xctestrun", run.name,
                "-destination", f"platform=iOS Simulator,id={device}",
                "-parallel-testing-enabled", "NO",
                "-only-testing:MilestonesUITests/GuestTests/testPairedGuests",
            ])
            for device in (args.phone, args.tablet)
        ]
        results = [test.wait() for test in tests]
        relay.shutdown()
        return max(results)


if __name__ == "__main__":
    raise SystemExit(main())
