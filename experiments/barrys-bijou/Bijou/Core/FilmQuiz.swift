import Foundation

struct FilmQuiz {
    enum Program: String, CaseIterable {
        case blockbusters = "Blockbusters", recent = "Recent hits", watched = "Watched"
    }

    struct Question {
        let film: Film
        let clue: String
        let options: [Film]

        // Save the year for the reveal unless two remakes need disambiguation.
        func optionLabel(_ option: Film) -> String {
            let remakes = options.contains { $0.id != option.id && $0.title.caseInsensitiveCompare(option.title) == .orderedSame }
            return remakes ? FilmQuiz.label(option) : option.title
        }
    }
    static let length = 10
    static let blockbusters = FilmQuiz(films: BoxOffice.films, grouped: true)
    static let recent = FilmQuiz(films: BoxOffice.films.filter { ($0.year ?? "") >= "2019" }, grouped: true)

    let eligible: [(Film, String)]
    let choices: [Film]
    private let grouped: Bool

    static func label(_ film: Film) -> String {
        film.year.map { "\(film.title) (\($0))" } ?? film.title
    }

    private static func words(_ value: String) -> [String] {
        value.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "en_US_POSIX"))
            .replacingOccurrences(of: "’", with: "").replacingOccurrences(of: "'", with: "")
            .components(separatedBy: CharacterSet.alphanumerics.inverted).filter { !$0.isEmpty }
    }

    private static let common: Set<String> = [
        "a", "an", "the", "and", "or", "of", "as", "at", "on", "in", "to", "from", "for", "with", "into",
        "by", "his", "her", "their", "they", "this", "that", "what", "when", "where", "who", "how", "why",
        "have", "has", "will", "must", "after", "before", "while", "through", "about", "which", "than",
        "some", "only", "first", "last", "new", "one", "two", "three", "part", "chapter", "volume", "iii"
    ]

    private static func terms(_ tokens: [String]) -> Set<String> {
        Set(tokens.compactMap { word in
            guard word.count >= 3, !common.contains(word), !word.allSatisfy(\.isNumber) else { return nil }
            // Also catch a possessive or plural form of a title name.
            return word.count > 3 && word.hasSuffix("s") ? String(word.dropLast()) : word
        })
    }

    // Check on device too: saved catalogs can outlive the adapter that supplied
    // them. Never show or narrate the unfiltered text of a rejected clue.
    private static func reveals(_ title: String, in clue: String, terms clueTerms: Set<String>) -> Bool {
        let tokens = words(title.replacingOccurrences(of: #"\s*\(\d{4}\)\s*$"#, with: "", options: .regularExpression))
        guard !tokens.isEmpty else { return false }
        if clue.contains(" " + tokens.joined(separator: " ") + " ") { return true }
        // A franchise, character or subtitle can give it away without the full title.
        if !terms(tokens).isDisjoint(with: clueTerms) { return true }
        // Catch a compound printed as one word on just one side (Spider-Man / Spiderman).
        let name = tokens.filter { !common.contains($0) && !$0.allSatisfy(\.isNumber) }.joined()
        return name.count >= 5 && clue.replacingOccurrences(of: " ", with: "").contains(name)
    }

    init(films: [Film], grouped: Bool = false) {
        self.grouped = grouped
        var ids = Set<String>(), paths = Set<String>(), labels = Set<[String]>(), clues = Set<[String]>()
        var pool: [(Film, String)] = [], options: [Film] = []
        for film in films.filter(\.isViewed) {
            let id = film.tmdbEntry?.absoluteString ?? film.id, label = Self.words(Self.label(film))
            guard !paths.contains(film.id), !ids.contains(id), !labels.contains(label), !label.isEmpty else { continue }
            paths.insert(film.id); ids.insert(id); labels.insert(label); options.append(film)
            guard let clue = film.quizClue, (40...2000).contains(clue.count) else { continue }
            let normalized = Self.words(clue), terms = Self.terms(normalized)
            let phrase = " " + normalized.joined(separator: " ") + " "
            let titles = Set([film.title] + (film.quizTitles ?? []))
            guard !titles.contains(where: { Self.reveals($0, in: phrase, terms: terms) }),
                  clues.insert(normalized).inserted else { continue }
            pool.append((film, clue))
        }
        eligible = pool; choices = options
    }

    private struct Profile {
        let year: Int?
        let genres, tags, terms: Set<String>
        init(_ film: Film) {
            year = film.year.flatMap { Int($0) }
            genres = Set(film.quizGenres ?? [])
            tags = FilmQuiz.terms(FilmQuiz.words(film.metadata?["tags"] ?? ""))
            terms = FilmQuiz.terms(FilmQuiz.words(film.quizClue ?? ""))
        }

        func affinity(to other: Profile) -> Int {
            let overlap = genres.intersection(other.genres).count
            var score = overlap == 0 ? 0 : 24 + 20 * overlap / genres.union(other.genres).count
            score += min(3, tags.intersection(other.tags).count) * 6
            score += min(4, terms.intersection(other.terms).count) * 4
            if let year, let then = other.year { score += max(0, 16 - abs(year - then)) }
            return score
        }
    }

    func round() -> [Question] {
        guard eligible.count >= Self.length else { return [] }
        let draws: [(Film, String)]
        if grouped {
            // One question per bill keeps a second question from recycling its answers.
            let bills = Dictionary(grouping: eligible, by: { $0.0.quizGenres?.first })
            draws = bills.values.compactMap { $0.randomElement() }.shuffled()
        } else {
            draws = eligible.shuffled()
        }
        guard draws.count >= Self.length else { return [] }
        let profiles = choices.map { ($0, Profile($0)) }
        return draws.prefix(Self.length).map { film, clue in
            let answer = Profile(film)
            let scores = profiles.compactMap { option, profile -> (Film, Int)? in
                guard option.id != film.id, !grouped || option.quizGenres == film.quizGenres else { return nil }
                return (option, answer.affinity(to: profile) + Int.random(in: 0...5))
            }
            let others = scores.sorted { $0.1 > $1.1 }.prefix(3).map(\.0)
            return Question(film: film, clue: clue, options: ([film] + others).shuffled())
        }
    }
}
