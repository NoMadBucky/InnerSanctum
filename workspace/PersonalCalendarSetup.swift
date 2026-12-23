import AppKit
import Security

// Standalone setup for one local Keychain item. No network, calendar access,
// command-line secrets, calendar service, or dependency on Family Nest.
final class AddressField: NSSecureTextField {
    // A standalone NSAlert has no Edit menu. Paste only on an explicit Command-V.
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
struct PersonalCalendarSetup {
    static func address(_ input: String) -> Data? {
        let text = input.trimmingCharacters(in: .whitespacesAndNewlines)
        let pattern = #"^https://calendar\.google\.com/calendar/ical/([A-Za-z0-9+@_.-]|%[0-9A-Fa-f]{2})+/private-[0-9a-fA-F]{32}/basic\.ics\z"#
        guard text.utf8.count <= 2048, text.range(of: pattern, options: .regularExpression) != nil,
              let id = text.split(separator: "/")[4].removingPercentEncoding,
              id != ".", id != "..",
              id.range(of: #"^[a-zA-Z0-9+@_.-]+\z"#, options: .regularExpression) != nil
        else { return nil }
        return Data(text.utf8)
    }

    @MainActor static func prompt() -> Data? {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        app.activate()
        let alert = NSAlert()
        alert.messageText = "Inner Sanctum — Personal calendar"
        let instructions = """
        Paste Google’s “Secret address in iCal format” using ⌘V.
        Save only on this Mac. This won’t load events, share the address or replace an existing calendar.
        """
        alert.informativeText = instructions
        alert.addButton(withTitle: "Save to Keychain")
        alert.addButton(withTitle: "Cancel").keyEquivalent = "\u{1b}"
        let field = AddressField(frame: NSRect(x: 0, y: 0, width: 360, height: 26))
        field.placeholderString = "Private Google Calendar iCal link"
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.window.level = .floating
        alert.window.collectionBehavior = .moveToActiveSpace
        defer { field.stringValue = "" }
        while alert.runModal() == .alertFirstButtonReturn {
            if let data = address(field.stringValue) { return data }
            field.stringValue = ""
            alert.informativeText = "That didn’t match a Google secret iCal link. Nothing saved.\n\n" + instructions
        }
        return nil
    }

    @MainActor static func main() {
        guard CommandLine.arguments.dropFirst() == ["setup"] else {
            print("Use setup to open the private prompt. Never supply an address on the command line.")
            exit(2)
        }
        let key: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "local.innersanctum.workspace.calendar",
            kSecAttrAccount as String: "personal-google-ical",
            kSecAttrSynchronizable as String: false
        ]
        switch SecItemCopyMatching(key as CFDictionary, nil) {
        case errSecItemNotFound: break
        case errSecSuccess:
            print("Personal calendar already configured. No changes.")
            return
        default:
            print("Could not check the local Keychain. No changes.")
            exit(1)
        }
        guard let data = prompt() else {
            print("Cancelled. No changes.")
            return
        }
        var item = key
        item[kSecValueData as String] = data
        item[kSecAttrLabel as String] = "Inner Sanctum — Personal Google Calendar"
        guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else {
            print("Could not add a new calendar item. No existing item was replaced.")
            exit(1)
        }
        var query = key
        query[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
              result as? Data == data else {
            print("Item added but read-back failed. Check the personal calendar item in Keychain Access.")
            exit(1)
        }
        print("Personal calendar saved and verified in the local Keychain. No events fetched.")
    }
}
