"""Synthetic wire replies for the system Python's real imaplib and email parser."""

import base64
from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import runpy
import ssl
import unittest
from unittest.mock import patch


READER = str(Path(__file__).with_name("mailbox.py"))
PRIMARY = "reader+%*{test}@custom.example.invalid"
PASSWORD = "".join(map(chr, range(32, 127))) + " "
SECTION = b"BODY[HEADER.FIELDS (FROM SUBJECT DATE)]"
UNAVAILABLE = {"error": "unavailable"}


def item(address=PRIMARY, password=PASSWORD, **extra):
    return base64.b64encode(json.dumps(dict(address=address, password=password, **extra)).encode())


def fetch(number, raw, flags=b"", after=False):
    attr = b"FLAGS (" + flags + b")"
    head = SECTION + b" {%d}\r\n" % len(raw) + raw
    parts = [head, attr] if after else [attr, head]
    return b"* %d FETCH (" % number + b" ".join(parts) + b")\r\n"


class Server(io.BytesIO):
    def __init__(self, total=1, unseen=1, rows=None):
        super().__init__(b"* OK synthetic greeting\r\n")
        self.commands = []
        self.literal_sizes = []
        self.address, self.password = PRIMARY, PASSWORD
        self.login_ok = False
        self.tls = None
        self.answers = {
            b"CAPABILITY": (b"* CAPABILITY IMAP4rev1\r\n", b"OK done"),
            b"LOGIN": (b"", b"OK welcome"),
            b"STATUS": (b'* STATUS "inbox" (UNSEEN %d MESSAGES %d)\r\n' % (unseen, total), b"OK done"),
            b"EXAMINE": (b"* %d EXISTS\r\n* OK [UNSEEN 1] first\r\n" % total, b"OK [READ-ONLY] done"),
            b"FETCH": (rows or fetch(1, b"Subject: Synthetic\r\n\r\n"), b"OK done"),
            b"LOGOUT": (b"* BYE done\r\n", b"OK done"),
        }

    def makefile(self, mode):
        return self

    def read(self, size):
        self.literal_sizes.append(size)
        return super().read(size)

    def sendall(self, data):
        tag, request = data[:-2].split(b" ", 1)
        command = request.split(b" ", 1)[0]
        if command == b"LOGIN":
            # Keep credentials out of command histories and assertion output.
            quoted = self.password.replace("\\", "\\\\").replace('"', '\\"')
            self.login_ok = data.endswith(b"\r\n") and request == f'LOGIN "{self.address}" "{quoted}"'.encode()
            request = command
        self.commands.append(request)
        reply, completion = self.answers.get(command, (b"", b"BAD denied"))
        self.seek(0)
        self.truncate()
        self.write(reply + tag + b" " + completion + b"\r\n")
        self.seek(0)

    def shutdown(self, how):
        pass


class MailboxTests(unittest.TestCase):
    def read(self, server, value=None, invalid_cert=False, *, args=(), status=0):
        def wrap(context, sock, server_hostname=None):
            sock.tls = (server_hostname, context.check_hostname, context.verify_mode, context.minimum_version)
            if invalid_cert:
                raise ssl.SSLCertVerificationError("private certificate diagnostic")
            return sock

        output, errors = io.StringIO(), io.StringIO()
        source = io.TextIOWrapper(io.BytesIO(value if value is not None else item(server.address, server.password)))
        with patch("socket.create_connection", return_value=server) as connect, \
                patch.object(ssl.SSLContext, "load_default_certs"), \
                patch.object(ssl.SSLContext, "wrap_socket", wrap), \
                patch("sys.argv", [READER, *args]), \
                patch("sys.stdin", source), redirect_stdout(output), redirect_stderr(errors):
            code = 0
            try:
                runpy.run_path(READER, run_name="__main__")
            except SystemExit as stopped:
                code = stopped.code
        self.assertEqual(errors.getvalue(), "")
        self.assertEqual(code, status)
        if connect.called:
            connect.assert_called_once_with(("imap.mailbox.org", 993), 8)
            self.assertEqual(server.tls, ("imap.mailbox.org", True, ssl.CERT_REQUIRED, ssl.TLSVersion.TLSv1_2))
        else:
            self.assertIsNotNone(value)
        if status:
            self.assertEqual(output.getvalue(), "")
            return None
        return json.loads(output.getvalue())

    def test_fixed_commands_and_newest_eight_by_arrival(self):
        newest = (b"From: =?UTF-8?Q?Ren=C3=A9e?= <sender@example.invalid>\r\n"
                  b"Subject: =?UTF-8?Q?One=0D=0Atwo=E2=80=AE?=\r\n"
                  b"  https://example.invalid/private <img src=x>\r\n"
                  b"Date: Thu, 01 Jan 1970 01:00:01 +0100\r\n\r\n")
        rows = fetch(10, newest, b"\\Answered \\sEeN", after=True)
        rows += fetch(9, b"Subject: FLAGS (\\Seen)\r\nDate: invalid\r\n\r\n", b"$Seen \\Recent")
        rows += b"".join(fetch(n, b"Subject: %d\r\nDate: Thu, 2 Jan 2020 00:00:00 +0000\r\n\r\n" % n,
                               b"" if n % 2 else b"\\Seen") for n in [3, 7, 8, 4, 6, 5])
        server = Server(10, 5, rows)
        result = self.read(server)
        self.assertTrue(server.login_ok)
        self.assertTrue(server.closed)
        self.assertEqual(server.commands, [b"CAPABILITY", b"LOGIN", b"STATUS INBOX (MESSAGES UNSEEN)",
                                           b"EXAMINE INBOX", b"FETCH 3:10 (FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])",
                                           b"LOGOUT"])
        self.assertEqual(result.keys(), {"total", "unread", "messages"})
        self.assertEqual((result["total"], result["unread"]), (10, 5))
        messages = result["messages"]
        self.assertEqual(messages[0], {"sender": "Renée", "subject": "One two [link]", "date": 1000, "unread": False})
        self.assertEqual(messages[1], {"sender": "Unknown sender", "subject": "FLAGS (\\Seen)", "date": None, "unread": True})
        self.assertEqual([m["subject"] for m in messages[2:]], list("876543"))
        self.assertEqual([m["unread"] for m in messages[2:]], [False, True] * 3)

    def test_absent_stale_or_invalid_status_never_prompts_a_search(self):
        for reply in [(b"", b"NO private"), (b"", b"BAD unsupported"),
                      (b"* STATUS Archive (MESSAGES 1 UNSEEN 1)\r\n", b"OK done"),
                      (b"* STATUS INBOX (MESSAGES 2 UNSEEN 1)\r\n", b"OK done"),
                      (b"* STATUS INBOX (MESSAGES 1 UNSEEN 2)\r\n", b"OK done")]:
            server = Server()
            server.answers[b"STATUS"] = reply
            result = self.read(server)
            self.assertIsNone(result["unread"])
            self.assertTrue(result["messages"][0]["unread"])
            self.assertFalse(any(b"SEARCH" in cmd for cmd in server.commands))
        server = Server(0, 0)
        self.assertEqual(self.read(server), {"messages": [], "total": 0, "unread": 0})
        self.assertFalse(any(b"FETCH" in cmd for cmd in server.commands))

    def test_incomplete_and_unrelated_replies(self):
        valid = b"From: " + b"x" * 160 + b" <a@example.invalid>\r\nSubject: " + b"y" * 300 + b"\r\n\r\n"
        raw = b"Subject: unexpected\r\n\r\n"
        rows = (fetch(1, valid) + fetch(2, raw + b"unexpected body") + fetch(3, b"To: private\r\n" + raw)
                + fetch(4, raw).replace(b"FLAGS () ", b"") + fetch(5, raw, b'"\\Seen"')
                + fetch(6, b"Subject: duplicate\r\n" + raw) + fetch(30, raw) + b"* 6 FETCH (FLAGS (\\Seen))\r\n")
        self.assertEqual(self.read(Server(6, 3, rows)), {
            "messages": [{"sender": "x" * 120, "subject": "y" * 240, "date": None, "unread": True}],
            "partial": True, "total": 6, "unread": 3,
        })

    def test_credentials_and_command_injection_rejected_before_connect(self):
        for value in [b"", b"!" * 4097, b"not base64", item() + b"\n", base64.b64encode(b"\xff"),
                      base64.b64encode(b'{"address":"a@b.invalid","password":"x","password":"y"}'),
                      item(folder="Archive"), item(host="other.invalid"), item(password=7), item(password=""),
                      item(password="x" * 257), item(password="x\r\nA STORE 1 +FLAGS (\\Seen)"),
                      item(password="\0"), item(password="\x7f"), item(password="é"), item("user"),
                      item("user@" + "a." * 124 + "xx"), item("x@@example.invalid"), item("a..b@example.invalid"),
                      item('x"@example.invalid'), item("x y@example.invalid"), item("x@example.invalid\nA CLOSE")]:
            server = Server()
            self.assertEqual(self.read(server, value), {"error": "auth"})
            self.assertIsNone(server.tls)
        server = Server(0, 0)
        server.address, server.password = "a@" + "b." * 125 + "zz", " " + "x" * 254 + " "
        self.assertEqual(self.read(server)["total"], 0)
        self.assertTrue(server.login_ok)

    def test_only_the_exact_check_flag_enables_silent_tls_failure(self):
        for args, status, expected in [((), 0, UNAVAILABLE), (("--check", "extra"), 0, UNAVAILABLE),
                                       (("--check",), 10, None)]:
            with self.subTest(args=args):
                server = Server()
                self.assertEqual(self.read(server, invalid_cert=True, args=args, status=status), expected)
                self.assertEqual(server.commands, [])

    def test_auth_and_success_keep_the_same_json_in_both_modes(self):
        for args in [(), ("--check",)]:
            with self.subTest(args=args):
                self.assertEqual(self.read(Server(), b"invalid", args=args), {"error": "auth"})
                server = Server()
                server.answers[b"LOGIN"] = (b"", b"NO [AUTHENTICATIONFAILED] private")
                self.assertEqual(self.read(server, args=args), {"error": "auth"})
                self.assertEqual(server.commands, [b"CAPABILITY", b"LOGIN", b"LOGOUT"])
                self.assertTrue(server.closed)
                self.assertEqual(self.read(Server(0, 0), args=args), {"messages": [], "total": 0, "unread": 0})

    def test_bad_or_oversized_replies_report_a_phase_only_during_setup(self):
        unexpected_header = b"To: private@example.invalid\r\nSubject: private\r\n\r\n"
        for phase, command, reply, tag in [
            (11, b"LOGIN", b"* BYE private\r\n", b"NO private"),
            (11, b"LOGIN", b"", b"NO [UNAVAILABLE] private"),
            (11, b"LOGIN", b"", b"BAD private"),
            (12, b"STATUS", b"* BYE private\r\n", b"NO private"),
            (13, b"EXAMINE", b"* 12345678901 EXISTS\r\n", b"OK done"),
            (13, b"EXAMINE", b"* 1 EXISTS\r\n", b"OK [READ-WRITE] done"),
            (13, b"EXAMINE", b"", b"NO private"),
            (14, b"FETCH", b"", b"NO private"),
            (14, b"FETCH", b"* OK " + b"x" * 8193 + b"\r\n", b"OK done"),
            (14, b"FETCH", b"* OK notice\r\n" * 257, b"OK done"),
            (14, b"FETCH", (b"* OK " + b"x" * 8000 + b"\r\n") * 70, b"OK done"),
            (15, b"FETCH", fetch(1, unexpected_header), b"OK done"),
            (16, b"FETCH", b"* 1 FETCH (FLAGS () BODY[] {9}\r\n", b"OK done"),
            (17, b"FETCH", b"* 1 FETCH (FLAGS () " + SECTION + b" {90000}\r\n", b"OK done"),
        ]:
            for args, status, expected in [((), 0, UNAVAILABLE), (("--check",), phase, None)]:
                with self.subTest(command=command, phase=phase, args=args):
                    server = Server()
                    server.answers[command] = (reply, tag)
                    self.assertEqual(self.read(server, args=args, status=status), expected)
                    self.assertTrue(server.closed)
                    self.assertEqual(server.literal_sizes, [len(unexpected_header)] if phase == 15 else [])


if __name__ == "__main__":
    unittest.main()
