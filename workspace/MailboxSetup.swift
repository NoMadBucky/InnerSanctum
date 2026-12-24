import Foundation

enum MailboxCredential {
    static func encode(address: String, password: String) -> Data? {
        // An ASCII dot-atom and a public domain, including custom domains.
        let atom = #"[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"#
        let label = #"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"#
        let email = #"\A\#(atom)(?:\.\#(atom))*@\#(label)(?:\.\#(label))+\z"#
        guard address.utf8.count <= 254,
              address.utf8.allSatisfy({ (33...126).contains($0) }),
              address.range(of: email, options: .regularExpression) != nil,
              (1...256).contains(password.utf8.count),
              password.utf8.allSatisfy({ (32...126).contains($0) }) else { return nil }

        // security(1) reads one printable value. Preserve even outer password spaces.
        let json = try? JSONSerialization.data(
            withJSONObject: ["address": address, "password": password],
            options: [.sortedKeys, .withoutEscapingSlashes])
        return json?.base64EncodedData()
    }
}

#if !MAILBOX_SETUP_TEST
import AppKit
import Security

private final class MailboxField: NSSecureTextField {
    // The standalone alert has no Edit menu. Paste only on the user's Command-V.
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        if event.modifierFlags.intersection(.deviceIndependentFlagsMask) == .command,
           event.charactersIgnoringModifiers == "v", let editor = currentEditor() {
            editor.paste(nil)
            return true
        }
        return super.performKeyEquivalent(with: event)
    }
}

@main
@MainActor
struct MailboxSetup {
    static let label = "Inner Sanctum — mailbox.org Inbox"

    static func alert(_ message: String, action: String? = nil) -> NSAlert {
        let alert = NSAlert()
        alert.messageText = label
        alert.informativeText = message
        if let action {
            alert.addButton(withTitle: action)
            alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
        }
        alert.window.isRestorable = false
        alert.window.level = .floating
        alert.window.collectionBehavior = .moveToActiveSpace
        return alert
    }

    static func prompt() -> Data? {
        let instructions = """
        Enter your full primary email address, including any custom domain. Use a dedicated mailbox.org Email app password with only IMAP enabled (SMTP off).

        Never enter your main password or a 2FA code.
        """
        let entry = alert(instructions, action: "Continue")
        let form = NSView(frame: NSRect(x: 0, y: 0, width: 360, height: 106))
        func field(_ name: String, y: CGFloat) -> MailboxField {
            let title = NSTextField(labelWithString: name)
            title.setFrameOrigin(NSPoint(x: 0, y: y + 28))
            form.addSubview(title)
            let input = MailboxField(frame: NSRect(x: 0, y: y, width: 360, height: 26))
            input.setAccessibilityLabel(name)
            input.cell?.allowsUndo = false
            input.isAutomaticTextCompletionEnabled = false
            if #available(macOS 15.2, *) { input.allowsWritingTools = false }
            form.addSubview(input)
            return input
        }
        let address = field("Primary email address", y: 58)
        let password = field("Email app password · IMAP only", y: 0)
        entry.accessoryView = form
        entry.window.initialFirstResponder = address
        address.nextKeyView = password
        defer {
            address.stringValue = ""
            password.stringValue = ""
        }
        while entry.runModal() == .alertFirstButtonReturn {
            if let data = MailboxCredential.encode(address: address.stringValue, password: password.stringValue) {
                return data
            }
            address.stringValue = ""
            password.stringValue = ""
            entry.informativeText = """
            Check both fields. Use an ASCII email address (up to 254 characters) and 1–256 printable ASCII password characters. Nothing saved.

            \(instructions)
            """
        }
        return nil
    }

    static func confirm() -> Bool {
        let confirmation = alert("""
        Confirm this is a dedicated IMAP-only Email app password. Save it and your address in this Mac’s login Keychain without syncing?

        Signed-in Home tabs, including those in remembered browsers, will show total and unread INBOX counts and the sender, subject, date and read status of the latest 8 messages.

        Home won’t fetch bodies or attachments or change flags. The app password itself may allow changes.
        """, action: "Confirm & Save")
        // Return in either field must never authorize a write.
        confirmation.buttons[0].keyEquivalent = ""
        confirmation.window.defaultButtonCell = nil
        return confirmation.runModal() == .alertFirstButtonReturn
    }

    // security(1) searches file-based keychains. The default can be a different
    // keychain, so use only the existing login keychain on that search list.
    static func loginKeychain() -> SecKeychain? {
        var list: CFArray?
        guard SecKeychainCopySearchList(&list) == errSecSuccess,
              let keychains = list as? [SecKeychain] else { return nil }
        let login = NSHomeDirectory() + "/Library/Keychains/login.keychain"
        return keychains.first { keychain in
            var buffer = [CChar](repeating: 0, count: Int(MAXPATHLEN))
            var length = UInt32(buffer.count)
            guard SecKeychainGetPath(keychain, &length, &buffer) == errSecSuccess else { return false }
            let path = String(cString: buffer)
            return path == login || path == login + "-db"
        }
    }

    static func main() {
        guard CommandLine.arguments.dropFirst() == ["setup"] else { exit(2) }
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.activate()
        guard let login = loginKeychain() else {
            alert("Login Keychain unavailable. Nothing saved.").runModal()
            exit(1)
        }
        let key: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "local.innersanctum.workspace.mailbox",
            kSecAttrAccount as String: "personal-imap",
            kSecAttrSynchronizable as String: false
        ]
        // Avoid shadowing another item found by the reader. Don't request its data.
        switch SecItemCopyMatching(key as CFDictionary, nil) {
        case errSecItemNotFound: break
        case errSecSuccess:
            alert("Inbox is already configured. No changes.").runModal()
            return
        default:
            alert("Couldn’t check the Keychain. Nothing saved.").runModal()
            exit(1)
        }
        guard let data = prompt(), confirm() else { return }
        var item = key
        item[kSecUseKeychain as String] = login
        item[kSecAttrLabel as String] = label
        item[kSecValueData as String] = data
        // Add only, with the default access controls. A concurrent add also fails closed.
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else {
            alert("Couldn’t save a new item. No existing item was replaced.").runModal()
            exit(1)
        }
        var query = key
        query[kSecMatchSearchList as String] = [login]
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              result as? Data == data else {
            alert("Item added, but verification failed. Check the Inbox item in Keychain Access.").runModal()
            exit(1)
        }
        alert("Saved and verified on this Mac. Setup didn’t connect to your mailbox.").runModal()
    }
}
#endif
