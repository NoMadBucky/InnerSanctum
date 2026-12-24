"""Read one Keychain item on stdin and emit only a bounded INBOX summary."""

import base64
from email import policy
from email.parser import BytesHeaderParser
import imaplib
import json
import re
import ssl
import sys
import unicodedata


ATOM = r"[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
LABEL = r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
ADDRESS = re.compile(rf"{ATOM}(?:\.{ATOM})*@{LABEL}(?:\.{LABEL})+")
AUTH_CODE = re.compile(rb"\[(?:AUTHENTICATIONFAILED|AUTHORIZATIONFAILED|EXPIRED)\]", re.I)
LINK = re.compile(r"(?:[a-z][a-z0-9+.-]{0,31}://|//|www\.|mailto:|data:|javascript:|tel:)\S+", re.I)
SECTION = rb'BODY\[HEADER\.FIELDS \((?:FROM|"FROM") (?:SUBJECT|"SUBJECT") (?:DATE|"DATE")\)\] \{([0-9]{1,5})\}'
PREFIX = rb'\((?:FLAGS \(([^()]*)\) )?' + SECTION
LITERAL = re.compile(rb'\* [1-9][0-9]{0,9} FETCH ' + PREFIX + rb'\r\n', re.I)
FETCH = re.compile(rb'([1-9][0-9]{0,9}) ' + PREFIX + rb'(?: FLAGS \(([^()]*)\))?\)', re.I)


def credentials(encoded):
    def item(pairs):
        if len(pairs) != 2:  # Reject duplicate keys as well as extra options.
            raise ValueError
        return dict(pairs)

    raw = base64.b64decode(encoded, validate=True)
    if base64.b64encode(raw) != encoded:
        raise ValueError
    value = json.loads(raw.decode("utf-8"), object_pairs_hook=item)
    address, password = value["address"], value["password"]
    if (len(address) > 254 or not ADDRESS.fullmatch(address)
            or not re.fullmatch(r"[ -~]{1,256}", password)):
        raise ValueError
    return address, password


class Inbox(imaplib.IMAP4_SSL):
    """Limit the wire data before imaplib allocates or queues server replies."""

    # The setup companion uses only these fixed exit statuses. One worker
    # serves one request. Never surface a server reply or exception string.
    stage = 10

    def __init__(self):
        self.remaining = 512 * 1024
        self.lines = 256
        context = ssl.create_default_context()
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        super().__init__("imap.mailbox.org", 993, ssl_context=context, timeout=8)

    def _log(self, line):
        # Even with debugging off, imaplib normally retains the LOGIN command.
        pass

    def readline(self):
        line = self.file.readline(8193)
        self.lines -= 1
        self.remaining -= len(line)
        if len(line) > 8192 or self.lines < 0 or self.remaining < 0:
            raise self.abort()
        if re.search(rb"\{[0-9]+\}\r\n\Z", line) and not LITERAL.fullmatch(line):
            Inbox.stage = 16
            raise self.abort()
        return line

    def read(self, size):
        self.remaining -= size
        if self.state != "SELECTED" or size > 32768 or self.remaining < 0:
            Inbox.stage = 17
            raise self.abort()
        data = super().read(size)
        if len(data) != size:
            raise self.abort()
        return data


def counts(client):
    # Ask before EXAMINE. Its own UNSEEN response is a sequence number, not
    # the unread count. Never fall back to an unbounded SEARCH.
    try:
        status, data = client.status("INBOX", "(MESSAGES UNSEEN)")
    except imaplib.IMAP4.abort:
        raise
    except imaplib.IMAP4.error:
        return {}
    if status != "OK" or len(data) != 1 or not isinstance(data[0], bytes):
        return {}
    match = re.fullmatch(rb'(?:INBOX|"INBOX") \((MESSAGES|UNSEEN) ([0-9]{1,10}) '
                         rb'(MESSAGES|UNSEEN) ([0-9]{1,10})\)', data[0].upper())
    if not match or match[1] == match[3]:
        return {}
    return {match[1]: int(match[2]), match[3]: int(match[4])}


def display(text, limit, fallback):
    text = "".join(" " if c.isspace() else c for c in text
                   if c.isspace() or not unicodedata.category(c).startswith("C"))
    text = re.sub(r"<[^<>]*>|[<>]", " ", text)
    return " ".join(LINK.sub("[link]", text).split())[:limit].strip() or fallback


def header(raw, unread):
    # Decode RFC 2047 only after checking the literal contains just the
    # requested fields. Bound the input to the structured address parser too.
    mail = BytesHeaderParser(policy=policy.default).parsebytes(raw)
    fields = set()
    for name, value in mail.raw_items():
        name = name.lower()
        if name not in ("from", "subject", "date") or name in fields or len(value) > 8192:
            raise ValueError
        fields.add(name)
    if mail.defects or mail.get_payload():
        raise ValueError
    addresses = mail["From"].addresses if "from" in fields else ()
    sender = (addresses[0].display_name or addresses[0].addr_spec) if addresses else ""
    date = None
    try:
        parsed = mail["Date"].datetime if "date" in fields else None
        if parsed and parsed.tzinfo:
            date = int(parsed.timestamp()) * 1000
    except (TypeError, ValueError, OverflowError, OSError):
        pass  # Some versions of email raise for an invalid Date.
    return {
        "sender": display(sender, 120, "Unknown sender"),
        "subject": display(mail.get("Subject", ""), 240, "(No subject)"),
        "date": date,
        "unread": unread,
    }


def recent(client, total):
    if not total:
        return []
    start = max(1, total - 7)
    Inbox.stage = 14
    status, data = client.fetch(f"{start}:{total}", "(FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])")
    if status != "OK":
        raise ValueError
    rows = {}
    Inbox.stage = 15
    # imaplib separates each literal from its closing line. FLAGS can be on
    # either side; never infer them from another response or from header text.
    for part, tail in zip(data, data[1:]):
        if not isinstance(part, tuple) or not isinstance(tail, bytes):
            continue
        prefix, raw = part
        match = FETCH.fullmatch(prefix + tail)
        if not match:
            continue
        number, before, size, after = match.groups()
        seq = int(number)
        if not start <= seq <= total or seq in rows or len(raw) != int(size) or (before is None) == (after is None):
            continue
        flags = before if before is not None else after
        if not re.fullmatch(rb'(?:\\?[^\x00-\x20\x7f-\xff(){%*"\\]+(?: |$))*', flags):
            continue
        try:
            rows[seq] = header(raw, b"\\seen" not in flags.lower().split())
        except Exception:
            # Malformed MIME or date/address syntax can break one row.
            continue
    if not rows:
        raise ValueError
    return [rows[seq] for seq in sorted(rows, reverse=True)]


def summary(client):
    Inbox.stage = 12
    known = counts(client)
    Inbox.stage = 13
    status, data = client.select("INBOX", readonly=True)  # EXAMINE only
    if (status != "OK" or "READ-WRITE" in client.untagged_responses
            or len(data) != 1 or not re.fullmatch(rb"0|[1-9][0-9]{0,9}", data[0])):
        raise ValueError
    total = int(data[0])
    if total > 0xffffffff:
        raise ValueError
    unread = None
    if known.get(b"MESSAGES") == total and known[b"UNSEEN"] <= total:
        unread = known[b"UNSEEN"]
    rows = recent(client, total)
    result = {"messages": rows, "total": total, "unread": unread}
    if len(rows) < min(total, 8):
        result["partial"] = True
    return result


def read_inbox(address, password):
    client = Inbox()
    Inbox.stage = 11
    try:
        try:
            # login() quotes only the password. ADDRESS excludes both quote
            # and backslash; quote the address too, including IMAP wildcards.
            client.login(f'"{address}"', password)
        except imaplib.IMAP4.abort:
            raise
        except imaplib.IMAP4.error as error:
            # login() raises with the tagged NO bytes on rejection. Keep
            # protocol failures and temporary outages classified as unavailable.
            reason = error.args[0]
            if not isinstance(reason, bytes) or (reason.startswith(b"[") and not AUTH_CODE.match(reason)):
                raise
            result = {"error": "auth"}
        else:
            result = summary(client)
    except Exception:
        client.shutdown()
        raise
    # Never issue CLOSE (which can expunge mail) or reuse a connection.
    try:
        client.logout()
    except Exception:
        client.shutdown()
    return result


def main():
    try:
        encoded = sys.stdin.buffer.read(4097)
        if len(encoded) > 4096:
            raise ValueError
        address, password = credentials(encoded)
    except Exception:
        return {"error": "auth"}
    try:
        return read_inbox(address, password)
    except Exception:
        # Neither IMAP diagnostics nor exception text may leave this process.
        if sys.argv[1:] == ["--check"]:
            raise SystemExit(Inbox.stage) from None
        return {"error": "unavailable"}


if __name__ == "__main__":
    print(json.dumps(main()))
