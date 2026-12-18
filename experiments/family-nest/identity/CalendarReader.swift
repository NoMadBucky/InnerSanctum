import Foundation
import Security

// Private macOS helper. Only this executable needs access to the subscription.
// Use the same parser as a phone, with the requesting phone's local day boundary.
@main
struct CalendarReader {
    private static var key: [String: Any] { [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "fyi.lounge.familynest.identity",
        kSecAttrAccount as String: "private-google-calendar",
        kSecAttrSynchronizable as String: false,
    ] }

    private static func saved() throws -> CalendarFeed {
        var query = key
        query[kSecReturnData as String] = true
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data, let source = CalendarFeed(String(decoding: data, as: UTF8.self))
        else { throw GoogleCalendar.Problem.calendar }
        return source
    }

    static func main() async {
        do {
            let args = Array(CommandLine.arguments.dropFirst())
            if args == ["setup"] {
                guard isatty(STDIN_FILENO) == 0,
                      let line = readLine(), let source = CalendarFeed(line) else {
                    throw GoogleCalendar.Problem.calendar
                }
                _ = try await source.read()
                var item = key
                item[kSecValueData as String] = Data(source.url.absoluteString.utf8)
                // Never silently overwrite an existing family calendar.
                guard SecItemAdd(item as CFDictionary, nil) == errSecSuccess else {
                    throw GoogleCalendar.Problem.calendar
                }
                print("Calendar verified and saved in this Mac’s Keychain.")
                return
            }
            if args == ["check"] {
                _ = try await saved().read()
                print("Calendar read succeeded.")
                return
            }
            guard args.count == 2, args[0] == "agenda", let zone = TimeZone(identifier: args[1]),
                  TimeZone.current == zone else {
                throw GoogleCalendar.Problem.calendar
            }
            let result = try await saved().read()
            let encoder = JSONEncoder()
            encoder.dateEncodingStrategy = .secondsSince1970
            FileHandle.standardOutput.write(try encoder.encode(result.forFamily()))
        } catch {
            // URLSession errors and parser diagnostics can contain the private URL.
            FileHandle.standardError.write(Data("Calendar unavailable.\n".utf8))
            exit(1)
        }
    }
}
