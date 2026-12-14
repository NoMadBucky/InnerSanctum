import XCTest
@testable import BijouCore

final class FilmQuizTests: XCTestCase {
    private func film(_ title: String, year: String = "2024", clue: String, genre: String = "Drama") -> Film {
        Film(ref: FilmRef(path: "\(title)-\(year)", personalID: nil), title: title, watched: nil, year: year,
             description: nil, body: "", sources: [], posterKey: nil, viewed: true, quizClue: clue, quizGenres: [genre])
    }

    func testCluesCannotNameACharacterFranchiseSubtitleOrAlternateTitle() {
        let leaks = [
            ("The García Sisters (1998)", "Garcia’s two daughters are forced to share a hotel room after a storm."),
            ("The Clockmaker: A Paris Story", "An apprentice to a clockmaker finds a letter under the floorboards."),
            ("Blue Harbour II", "A long lost brother returns to Blue Harbour after two decades abroad."),
            ("River-Stone", "A reporter for the Riverstone Gazette uncovers a fraud at the bank."),
            ("1917 (2019)", "In the spring of 1917 two soldiers set out on a perilous journey."),
            ("The Return", "A widow must defend her small café in Le Vieux Port from developers.")
        ]
        for (title, clue) in leaks {
            var movie = film(title, clue: clue)
            movie.quizTitles = ["Le Vieux Port"]
            XCTAssertTrue(FilmQuiz(films: [movie]).eligible.isEmpty, title)
        }
    }

    func testOptionsOnlyGiveYearsForRemakes() {
        let original = film("The Visit", year: "1964", clue: "")
        let remake = film("The Visit", year: "2015", clue: "")
        let other = film("The Visitor", clue: "")
        let question = FilmQuiz.Question(film: other, clue: "", options: [original, remake, other])
        XCTAssertEqual(question.options.map(question.optionLabel), ["The Visit (1964)", "The Visit (2015)", "The Visitor"])
    }

    func testPersonalAlternativesPreferSimilarFilmsOverRandomTitles() throws {
        var films = (0..<4).map {
            film("Mystery \($0)", year: "200\($0)", clue: "A detective uncovers a valuable painting hidden in locker number \($0).", genre: "Crime")
        }
        films += (0..<6).map {
            film("Musical \($0)", clue: "An ambitious singer auditions for the lead in the school show number \($0).", genre: "Music")
        }
        let round = FilmQuiz(films: films).round()
        let question = try XCTUnwrap(round.first { $0.film.id == films[0].id })
        XCTAssertEqual(Set(question.options.map(\.id)), Set(films.prefix(4).map(\.id)))
    }

    func testHouseProgramsWorkOfflineWithoutTheLibrary() {
        for pool in [FilmQuiz.blockbusters, FilmQuiz.recent] {
            let accepted = Set(pool.eligible.map { $0.0.id })
            XCTAssertEqual(accepted, Set(pool.choices.map(\.id)), "Every original clue should be playable.")
            let round = pool.round()
            XCTAssertEqual(round.count, FilmQuiz.length)
            XCTAssertEqual(Set(round.flatMap { $0.options.map(\.id) }).count, 4 * FilmQuiz.length)
            for question in round {
                XCTAssertTrue(question.options.allSatisfy { $0.quizGenres == question.film.quizGenres })
                XCTAssertTrue(question.options.contains { $0.id == question.film.id })
            }
        }
        XCTAssertTrue(FilmQuiz.recent.choices.allSatisfy { ($0.year ?? "") >= "2019" })
        XCTAssertTrue(FilmQuiz.blockbusters.choices.contains { ($0.year ?? "") < "2019" })
    }

    func testRoundUsesTenDistinctSafeCluesAndFourDistinctWatchedOptions() {
        var films = (0..<10).map { n in
            Film(ref: FilmRef(path: "\(n)", personalID: nil), title: "Feature \(n)", watched: nil, year: "1990",
                 description: nil, body: "", sources: [], posterKey: nil, viewed: true,
                 quizClue: "A projectionist uncovers a secret during screening number \(n) at the old theatre.")
        }
        XCTAssertTrue(FilmQuiz(films: Array(films.dropLast())).round().isEmpty)
        var unsafe = films[0]
        unsafe.quizClue = "The film FEATURE—0 is named directly in this synopsis and must not be used."
        XCTAssertTrue(FilmQuiz(films: [unsafe]).eligible.isEmpty)
        var unseen = films[1]; unseen.viewed = false
        XCTAssertTrue(FilmQuiz(films: [unseen]).choices.isEmpty)
        films.append(films[1])
        let round = FilmQuiz(films: films).round()
        XCTAssertEqual(round.count, 10)
        XCTAssertEqual(Set(round.map(\.film.id)).count, 10)
        for q in round {
            XCTAssertEqual(q.options.count, 4)
            XCTAssertEqual(Set(q.options.map(FilmQuiz.label)).count, 4)
            XCTAssertEqual(q.options.filter { $0.id == q.film.id }.count, 1)
        }
    }
}
