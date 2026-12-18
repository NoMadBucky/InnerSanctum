import Foundation
import Security

/// Per-install credentials, available only while this device is unlocked.
enum PhoneSecrets {
    enum Failure: Error { case inaccessible }

    private static func query(_ name: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: Bundle.main.bundleIdentifier!,
         kSecAttrAccount as String: name,
         kSecAttrSynchronizable as String: false]
    }

    static func load(_ name: String) throws -> Data? {
        var request = query(name)
        request[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data else { throw Failure.inaccessible }
        return data
    }

    static func save(_ data: Data, as name: String) throws {
        let key = query(name)
        let values: [String: Any] = [kSecValueData as String: data,
                                    kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let status = SecItemUpdate(key as CFDictionary, values as CFDictionary)
        if status == errSecItemNotFound {
            guard SecItemAdd(key.merging(values) { _, new in new } as CFDictionary, nil) == errSecSuccess
            else { throw Failure.inaccessible }
        } else if status != errSecSuccess { throw Failure.inaccessible }
    }

    static func remove(_ name: String) throws {
        let status = SecItemDelete(query(name) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.inaccessible }
    }
}

extension CalendarFeed {
    private static func key(_ account: UUID) -> String { "google-private-calendar/\(account.uuidString)" }

    static func saved(for account: UUID) throws -> Self? {
        guard let data = try PhoneSecrets.load(key(account)) else { return nil }
        guard let feed = Self(String(decoding: data, as: UTF8.self)) else { throw PhoneSecrets.Failure.inaccessible }
        return feed
    }

    func remember(for account: UUID) throws {
        try PhoneSecrets.save(Data(url.absoluteString.utf8), as: Self.key(account))
    }

    static func forget(for account: UUID) throws { try PhoneSecrets.remove(key(account)) }

    #if DEBUG
    // A paired development Mac can stage the address in the app's private,
    // non-backed-up cache. Never replace a subscription the owner already set.
    static func provision(for account: UUID) throws {
        let file = URL.cachesDirectory.appending(path: "calendar.setup")
        guard FileManager.default.fileExists(atPath: file.path) else { return }
        let data = try Data(contentsOf: file)
        try FileManager.default.removeItem(at: file)
        try? FileManager.default.removeItem(at: URL.cachesDirectory.appending(path: "calendar.connected"))
        if try saved(for: account) == nil {
            guard let feed = Self(String(decoding: data, as: UTF8.self)) else { throw GoogleCalendar.Problem.calendar }
            // Commit before fetching. The first download may be interrupted by
            // a tab change, locking the phone or losing the network.
            try feed.remember(for: account)
        }
        guard try saved(for: account) != nil else { throw PhoneSecrets.Failure.inaccessible }
        try Data("saved".utf8).write(to: URL.cachesDirectory.appending(path: "calendar.saved"))
    }

    static func confirmProvisioning() {
        // Non-sensitive, one-time status for the paired Mac.
        let pending = URL.cachesDirectory.appending(path: "calendar.saved")
        guard FileManager.default.fileExists(atPath: pending.path) else { return }
        try? FileManager.default.moveItem(at: pending, to: URL.cachesDirectory.appending(path: "calendar.connected"))
    }
    #endif
}
