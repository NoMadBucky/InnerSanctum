import Foundation
import Security

enum TMDbKeyring {
    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "org.innersanctum.bijou.discovery",
         kSecAttrAccount as String: "tmdb-read-token"]
    }

    static func read() throws -> String? {
        var q = query
        q[kSecReturnData as String] = true
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data,
              let token = String(data: data, encoding: .utf8), !token.isEmpty
        else { throw BijouError("Could not read the TMDb token from Keychain.") }
        return token
    }

    static func store(_ token: String?) throws {
        guard let token else {
            let status = SecItemDelete(query as CFDictionary)
            guard status == errSecSuccess || status == errSecItemNotFound else { throw BijouError("Could not remove the TMDb token.") }
            return
        }
        let value: [String: Any] = [kSecValueData as String: Data(token.utf8),
                                    kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var status = SecItemUpdate(query as CFDictionary, value as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(query.merging(value) { _, new in new } as CFDictionary, nil)
        }
        guard status == errSecSuccess else { throw BijouError("Could not save the TMDb token in Keychain.") }
    }
}

enum TMDbDiscovery {
    case direct(String)
    case mac(Credentials)

    init(credentials: Credentials?) throws {
        if let token = try TMDbKeyring.read() { self = .direct(token) }
        else if let credentials { self = .mac(credentials) }
        else { throw BijouError("To search over the internet, add a TMDb read token in Settings → Movie discovery.") }
    }

    private struct Page: Decodable {
        struct Hit: Decodable {
            let id: Int
            let title: String
            let release_date, overview, poster_path: String?
        }
        let results: [Hit]
        let total_pages: Int
    }
    func search(_ title: String, page: Int) async throws -> HomeClient.MoviePage {
        switch self {
        case .direct(let token):
            var url = URLComponents(string: "https://api.themoviedb.org/3/search/movie")!
            url.queryItems = [URLQueryItem(name: "query", value: title), URLQueryItem(name: "page", value: String(page))]
            return try await Self.decode(Self.fetch(url.url!, token: token))
        case .mac(let credentials):
            do { return try await HomeClient(credentials).searchTMDb(title, page: page) }
            catch let error as URLError {
                throw BijouError("\(error.localizedDescription) To search without your Mac, add a TMDb read token in Settings → Movie discovery.")
            }
        }
    }

    func previews(for movieID: Int) async throws -> [MoviePreview] {
        guard movieID > 0, movieID <= Int32.max else { throw BijouError("Invalid TMDb movie.") }
        switch self {
        case .direct(let token):
            let url = URL(string: "https://api.themoviedb.org/3/movie/\(movieID)/videos")!
            return try await MoviePreview.decode(Self.fetch(url, token: token), for: movieID)
        case .mac(let credentials):
            return try await HomeClient(credentials).previews(for: movieID)
        }
    }

    private static func fetch(_ url: URL, token: String) async throws -> Data {
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        let session = URLSession(configuration: .ephemeral)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: request)
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200: break
        case 401, 403: throw BijouError("TMDb rejected this device’s read token. Replace it in Settings → Movie discovery.")
        case 429: throw BijouError("TMDb is receiving too many requests. Try again shortly.")
        default: throw BijouError("TMDb could not complete the request. Try again later.")
        }
        return data
    }

    static func decode(_ data: Data) throws -> HomeClient.MoviePage {
        let page = try JSONDecoder().decode(Page.self, from: data)
        return HomeClient.MoviePage(results: page.results.map { hit in
            HomeClient.MovieHit(id: hit.id, title: hit.title, year: String((hit.release_date ?? "").prefix(4)),
                                overview: hit.overview ?? "", poster: hit.poster_path.flatMap {
                URL(string: "https://image.tmdb.org/t/p/w185")?.appendingPathComponent($0)
            })
        }, pages: min(page.total_pages, 500))
    }
}

/// Both search paths return TMDb video records. Only a validated provider key
/// goes into the player, never a URL or credentials supplied by a search result.
struct MoviePreview: Identifiable {
    let site: String
    let kind: String
    let official: Bool
    let embedURL: URL
    let watchURL: URL
    var id: URL { embedURL }
    var label: String { official ? "Official \(kind.lowercased())" : kind }

    var playerRequest: URLRequest {
        var request = URLRequest(url: embedURL)
        // WebKit doesn't supply a Referer for a top-level YouTube embed.
        if let app = Bundle.main.bundleIdentifier {
            request.setValue("https://\(app.lowercased())", forHTTPHeaderField: "Referer")
        }
        return request
    }

    private struct Videos: Decodable {
        struct Video: Decodable {
            let site, key, type: String?
            let official: Bool?
        }
        let id: Int
        let results: [Video]
    }

    static func decode(_ data: Data, for movieID: Int) throws -> [Self] {
        let videos = try JSONDecoder().decode(Videos.self, from: data)
        guard movieID > 0, videos.id == movieID else { throw BijouError("TMDb returned previews for a different movie.") }
        let previews = videos.results.compactMap { video -> Self? in
            guard let kind = video.type, kind == "Trailer" || kind == "Teaser",
                  let site = video.site, let key = video.key else { return nil }
            let embed, watch: String
            switch site {
            case "YouTube" where key.range(of: #"^[A-Za-z0-9_-]{11}\z"#, options: .regularExpression) != nil:
                embed = "https://www.youtube-nocookie.com/embed/\(key)?playsinline=1&rel=0"
                watch = "https://www.youtube.com/watch?v=\(key)"
            case "Vimeo" where key.range(of: #"^[1-9][0-9]{0,11}\z"#, options: .regularExpression) != nil:
                embed = "https://player.vimeo.com/video/\(key)?playsinline=1&dnt=1"
                watch = "https://vimeo.com/\(key)"
            default: return nil
            }
            return Self(site: site, kind: kind, official: video.official == true,
                        embedURL: URL(string: embed)!, watchURL: URL(string: watch)!)
        }
        var seen = Set<URL>()
        return previews.sorted { lhs, rhs in
            if lhs.kind != rhs.kind { return lhs.kind == "Trailer" }
            return lhs.official && !rhs.official
        }.filter { seen.insert($0.id).inserted }
    }
}
