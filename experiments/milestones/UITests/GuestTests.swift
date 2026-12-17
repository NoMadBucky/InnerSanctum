import XCTest

final class GuestTests: XCTestCase {
    private let app = XCUIApplication()
    private let phone = UIDevice.current.userInterfaceIdiom == .phone
    private func capture(_ name: String) {
        let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        image.name = name
        image.lifetime = .keepAlways
        add(image)
    }

    private func tap(_ item: XCUIElement) {
        XCTAssertTrue(item.wait(for: \.isHittable, toEqual: true, timeout: 20), item.description)
        if !item.isEnabled { XCTAssertTrue(item.wait(for: \.isEnabled, toEqual: true, timeout: 5)) }
        item.tap()
    }

    func testNicknameKeyboard() throws {
        try XCTSkipIf(phone, "iPad keyboard in both orientations")
        continueAfterFailure = false
        defer { XCUIDevice.shared.orientation = .portrait }
        app.launch()
        if app.buttons["Skip Intro"].exists { app.buttons["Skip Intro"].tap() }
        tap(app.buttons["Play Online"])
        for orientation in [UIDeviceOrientation.portrait, .landscapeLeft] {
            XCUIDevice.shared.orientation = orientation
            if orientation == .landscapeLeft { tap(app.buttons["Join Game"]) }
            let name = app.textFields["nickname"]
            tap(name)
            let keys = app.keyboards.keys.matching(NSPredicate(format: "label ==[c] 'a'")).firstMatch
            let visible = keys.wait(for: \.isHittable, toEqual: true, timeout: 4)
            capture(orientation == .portrait ? "Nickname portrait" : "Nickname landscape")
            XCTAssertTrue(visible)
            keys.tap()
            XCTAssertEqual((name.value as? String)?.lowercased(), orientation == .portrait ? "a" : "aa")
            name.typeText("\n")
            tap(app.buttons["Nickname keyboard"])
            tap(app.buttons["b"])
            XCTAssertTrue((name.value as? String)?.hasSuffix("b") == true)
            tap(app.buttons["Delete letter"])
            if orientation == .landscapeLeft {
                tap(app.buttons["Next"])
                for key in ["s", "u", "n", "Space", "s", "k", "y"] { tap(app.buttons[key]) }
                XCTAssertFalse(app.buttons["Join with Code"].isEnabled)
                for key in ["Space", "o", "a", "k"] { tap(app.buttons[key]) }
                XCTAssertEqual(app.textFields["invitation"].value as? String, "sun sky oak")
                XCTAssertTrue(app.buttons["Join with Code"].isEnabled)
            }
            capture(orientation == .portrait ? "Touch keys portrait" : "Touch keys landscape")
            tap(app.buttons["Done"])
        }
    }

    private func waitForLivePreview() {
        let later = app.staticTexts.matching(NSPredicate(format: "identifier == 'livePlacement' AND label CONTAINS ': After '"))
        XCTAssertTrue(later.firstMatch.waitForExistence(timeout: 25))
        // The active player went right; our own selection stays on the left.
        XCTAssertTrue(app.staticTexts["Gap 1 of 2"].exists)
        XCTAssertFalse(app.buttons["Place Here"].exists)
    }

    private func guessAlong() {
        waitForLivePreview()
        let guess = app.buttons["Guess Along"]
        let rail = app.scrollViews["timeline"]
        let target = rail.buttons["Select gap 1"]
        tap(app.buttons["Later"])
        if phone {
            tap(target)
        } else {
            let card = app.descendants(matching: .any)["drawnCard"]
            let start = card.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.4))
            start.press(forDuration: 0.1, thenDragTo: target.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)))
        }
        let ticket = rail.buttons["Confirm guess"]
        XCTAssertTrue(ticket.waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["observerGuess"].exists)
        XCTAssertTrue(app.staticTexts["Gap 1 of 2"].exists)
        XCTAssertTrue(app.staticTexts["livePlacement"].label.contains(": After "))
        capture("Choose a guess")
        if phone { tap(guess) } else { ticket.doubleTap() }
        let report = app.staticTexts["observerGuess"]
        XCTAssertTrue(report.waitForExistence(timeout: 5))
        XCTAssertTrue(report.label.hasPrefix("Your guess: Before "))
        XCTAssertFalse(guess.exists)
        XCTAssertTrue(app.staticTexts["Gap 2 of 2"].waitForExistence(timeout: 4))
        capture("Guess sent")
    }

    private func placeAfterGuess(from opponent: String) {
        let report = app.staticTexts["observerGuess"]
        XCTAssertTrue(report.waitForExistence(timeout: 20))
        let guess = report.label
        XCTAssertTrue(guess.hasPrefix("\(opponent)’s guess: Before "))
        XCTAssertTrue(app.staticTexts["Gap 2 of 2"].exists)
        capture("Opponent’s guess")
        tap(app.buttons["Place Here"])
        let countdown = app.staticTexts["turnCountdown"]
        XCTAssertTrue(countdown.waitForExistence(timeout: 3))
        XCTAssertTrue(countdown.label.hasPrefix("\(opponent)’s turn in "))
        let outcomes = [guess + " · Correct!", guess + " · Miss"]
        let result = app.staticTexts.matching(NSPredicate(format: "label IN %@", outcomes)).firstMatch
        XCTAssertTrue(result.waitForExistence(timeout: 6))
        // The two seats picked opposite sides of the only dated card.
        let placed = app.staticTexts["Added to your timeline"].exists
        XCTAssertEqual(report.label, guess + (placed ? " · Miss" : " · Correct!"))
        capture("Both guesses revealed")
    }

    // A test-only rendezvous passes the invitation between simulators.
    // Everything else, including synchronization, uses the normal game UI.
    private func enterLobby(players: Int) throws -> String {
        let environment = ProcessInfo.processInfo.environment
        guard let url = environment["MILESTONES_PAIR"].flatMap(URL.init(string:)),
              let guest = environment["MILESTONES_GUEST"] else {
            throw XCTSkip("Run with other simulators and an invitation relay.")
        }
        continueAfterFailure = false
        if !phone { XCUIDevice.shared.orientation = .landscapeLeft }
        app.launch()
        let skip = app.buttons["Skip Intro"]
        if skip.exists { skip.tap() }
        tap(app.buttons["Play Online"])
        if guest != "Ada" {
            tap(app.buttons["Join Game"])
        } else if players == 4 {
            tap(app.segmentedControls.buttons["Long Play"])
            tap(app.buttons["onlineCollection"])
            tap(app.buttons["Combine Packs…"])
            tap(app.buttons["World History"])
            tap(app.buttons["Use 2 packs"])
        }
        let name = app.textFields["nickname"]
        tap(name)
        name.typeText(guest)
        let start = app.buttons["Start Game"]
        if guest == "Ada" {
            name.typeText("\n")
            tap(app.buttons["Get Game Code"])
            let code = app.staticTexts["roomCode"]
            XCTAssertTrue(code.waitForExistence(timeout: 8))
            XCTAssertEqual(code.label.split(separator: " ").count, 3)
            XCTAssertFalse(start.isEnabled)
            capture("Share a code")
            _ = try Data(contentsOf: url.appendingPathComponent(code.label))
            XCTAssertTrue(app.staticTexts["lobbySeat.\(players - 1)"].waitForExistence(timeout: 35))
            capture("Lobby")
            tap(start)
        } else {
            let field = app.textFields["invitation"]
            tap(field)
            let code = String(decoding: try Data(contentsOf: url), as: UTF8.self)
            field.typeText(code + "\n")
            tap(app.buttons["Join with Code"])
            XCTAssertFalse(start.exists)
        }
        return guest
    }

    func testFourGuests() throws {
        defer { XCUIDevice.shared.orientation = .portrait }
        let guest = try enterLobby(players: 4)
        let first = app.buttons["openingCard.0"]
        XCTAssertTrue(first.waitForExistence(timeout: 30))
        if guest == "Ada" {
            tap(first)
            tap(app.buttons["Later"])
            let shared = app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Ben' AND label CONTAINS 'Cam'")).firstMatch
            let separate = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Dee’s guess: After'")).firstMatch
            XCTAssertTrue(shared.waitForExistence(timeout: 25))
            XCTAssertTrue(separate.waitForExistence(timeout: 25))
            XCTAssertTrue(app.staticTexts["Gap 2 of 2"].exists)
            capture("Group guesses")
        } else {
            waitForLivePreview()
            if guest == "Dee" { tap(app.buttons["Later"]) }
            tap(app.buttons["Guess Along"])
        }
        tap(app.buttons["Live standings"])
        tap(app.buttons["End After This Round"])
        XCTAssertTrue(app.staticTexts["Final round"].waitForExistence(timeout: 30))
        capture("Finish vote")
        tap(app.buttons["Done"])
        if guest != "Ada" {
            XCTAssertTrue(app.staticTexts["activePlayer"].wait(for: \.label, toEqual: "Your turn", timeout: 55))
            tap(first)
            XCTAssertFalse(app.staticTexts["observerGuess"].exists)
        }
        tap(app.buttons["Place Here"])
        if guest == "Ada" {
            XCTAssertTrue(app.staticTexts["turnCountdown"].waitForExistence(timeout: 4))
            capture("Group reveal")
        }
        XCTAssertTrue(app.buttons["See Results"].waitForExistence(timeout: 55))
        XCTAssertFalse(app.staticTexts["turnCountdown"].exists)
        tap(app.buttons["See Results"])
        let scores = app.staticTexts.matching(NSPredicate(format: "label ENDSWITH 'of 1 placed correctly'"))
        XCTAssertTrue(scores.firstMatch.waitForExistence(timeout: 8))
        XCTAssertEqual(scores.count, 4)
        capture("Group standings")
    }

    func testPairedGuests() throws {
        defer { XCUIDevice.shared.orientation = .portrait }
        _ = try enterLobby(players: 2)
        let place = app.buttons["Place Here"]
        let talk = app.buttons["tableTalk"]
        let first = app.buttons["openingCard.0"]
        XCTAssertTrue(first.waitForExistence(timeout: 20))
        XCTAssertFalse(app.buttons["Guess Along"].exists)
        capture("Opening")
        if phone {
            tap(first)
            tap(app.buttons["Later"])
            tap(talk)
            XCTAssertTrue(app.buttons["Dictate message"].waitForExistence(timeout: 4))
            tap(app.buttons["Conversation settings"])
            let playback = app.switches["Read messages aloud"].firstMatch
            XCTAssertTrue(playback.waitForExistence(timeout: 5))
            XCTAssertEqual(playback.value as? String, "0")
            playback.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 0.5))
                .withOffset(CGVector(dx: -36, dy: 0)).tap()
            XCTAssertTrue(app.sliders.firstMatch.waitForExistence(timeout: 4))
            capture("Playback controls")
            tap(app.navigationBars.buttons.firstMatch)
            let field = app.descendants(matching: .any)["message"].firstMatch
            tap(field)
            field.typeText("Good luck")
            tap(app.buttons["Send message"])
            capture("Table Talk")
            tap(app.buttons["Done"])
            XCTAssertTrue(talk.wait(for: \.label, toEqual: "Ben: 👏", timeout: 25))
            placeAfterGuess(from: "Ben")
            guessAlong()
            tap(app.buttons["👍"])
            XCTAssertTrue(place.waitForExistence(timeout: 25))
            XCTAssertFalse(app.staticTexts["observerGuess"].exists)
            capture("Second rotation")
        } else {
            guessAlong()
            XCTAssertTrue(talk.wait(for: \.label, toEqual: "Ada: Good luck", timeout: 40))
            capture("Watching Ada")
            tap(app.buttons["👏"])
            XCTAssertTrue(app.staticTexts["turnCountdown"].waitForExistence(timeout: 12))
            tap(first)
            tap(app.buttons["Later"])
            // Let the phone check its live marker before we trigger the reveal.
            XCTAssertTrue(talk.wait(for: \.label, toEqual: "Ada: 👍", timeout: 25))
            placeAfterGuess(from: "Ada")
        }
        for rotation in 2...10 {
            tap(place)
            if phone || rotation < 10 {
                XCTAssertTrue(app.staticTexts["turnCountdown"].waitForExistence(timeout: 4))
            }
        }
        tap(app.buttons["See Results"])
        XCTAssertTrue(app.buttons["Back to New Game"].waitForExistence(timeout: 5))
        XCTAssertFalse(talk.exists)
        let scores = app.staticTexts.matching(NSPredicate(format: "label ENDSWITH 'of 10 placed correctly'"))
        XCTAssertEqual(scores.count, 2)
        capture("Final standings")
    }
}
