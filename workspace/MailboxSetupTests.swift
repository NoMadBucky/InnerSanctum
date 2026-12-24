// Compile with MailboxSetup.swift and -parse-as-library -O -D MAILBOX_SETUP_TEST.
// This build excludes the prompt and all Keychain operations.
import Foundation

@main
enum MailboxSetupTests {
    static func main() {
        let encode = MailboxCredential.encode
        let address = "A+b@custom.example"
        let expected = "eyJhZGRyZXNzIjoiQStiQGN1c3RvbS5leGFtcGxlIiwicGFzc3dvcmQiOiIgIH5+fj8/PyBcIlxcLyAgIn0="
        precondition(encode(address, #"  ~~~??? "\/  "#) == Data(expected.utf8))

        let label = String(repeating: "a", count: 63)
        let longest = "\(label)@\(label).\(label).\(label.dropLast())"
        precondition(encode(longest, String(repeating: "~", count: 256)) != nil)
        precondition(encode("example@mailbox.org", " ") != nil)
        for invalid in ["", "name", "@example.org", "a@", "a@@example.org", "a@local",
                        "a..b@example.org", "a@-bad.example", "a@bad..example", "a b@example.org",
                        "é@example.org", " \(address)", address + "\n", address + "\0", longest + "a"] {
            precondition(encode(invalid, "x") == nil)
        }
        for invalid in ["", "\t", "\0", "x\n", "x\r", "\u{7f}", "é", String(repeating: "x", count: 257)] {
            precondition(encode(address, invalid) == nil)
        }
    }
}
