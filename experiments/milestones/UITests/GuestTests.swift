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

    private func guessAlong() {
        let menu = app.buttons["Guess Along"]
        XCTAssertTrue(app.staticTexts["Gap 2 of 2"].waitForExistence(timeout: 20))
        XCTAssertFalse(app.buttons["Place Here"].exists)
        tap(menu)
        let before = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Before '")).firstMatch
        XCTAssertTrue(before.waitForExistence(timeout: 5))
        let interval = before.label
        capture("Choose a guess")
        tap(before)
        let report = app.staticTexts["observerGuess"]
        XCTAssertTrue(report.waitForExistence(timeout: 5))
        XCTAssertEqual(report.label, "Your guess: \(interval)")
        XCTAssertFalse(menu.exists)
        XCTAssertTrue(app.staticTexts["Gap 2 of 2"].exists)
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
        let outcomes = [guess + " · Correct!", guess + " · Miss"]
        let result = app.staticTexts.matching(NSPredicate(format: "label IN %@", outcomes)).firstMatch
        XCTAssertTrue(result.waitForExistence(timeout: 6))
        // The two seats picked opposite sides of the only dated card.
        let placed = app.staticTexts["Added to your timeline"].exists
        XCTAssertEqual(report.label, guess + (placed ? " · Miss" : " · Correct!"))
        capture("Both guesses revealed")
    }

    // A test-only rendezvous passes the invitation between two simulators.
    // Everything else, including synchronization, uses the normal game UI.
    func testPairedGuests() throws {
        guard let url = ProcessInfo.processInfo.environment["MILESTONES_PAIR"].flatMap(URL.init(string:)) else {
            throw XCTSkip("Run with a paired simulator and an invitation relay.")
        }
        continueAfterFailure = false
        if !phone { XCUIDevice.shared.orientation = .landscapeLeft }
        defer { XCUIDevice.shared.orientation = .portrait }
        app.launch()
        let skip = app.buttons["Skip Intro"]
        if skip.exists { skip.tap() }
        tap(app.buttons["Play Online"])
        let name = app.textFields["nickname"]
        tap(name)
        name.typeText(phone ? "Ada" : "Ben")
        if phone {
            tap(app.buttons["Get Game Code"])
            let code = app.staticTexts["roomCode"]
            XCTAssertTrue(code.waitForExistence(timeout: 8))
            capture("Share a code")
            _ = try Data(contentsOf: url.appendingPathComponent(code.label))
        } else {
            tap(app.buttons["Join Game"])
            let field = app.textFields["invitation"]
            tap(field)
            let code = String(decoding: try Data(contentsOf: url), as: UTF8.self)
            field.typeText(code)
            tap(app.buttons["Join with Code"])
        }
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
            tap(app.buttons["Pass to Ben"])
            XCTAssertTrue(app.staticTexts["Watching live"].waitForExistence(timeout: 25))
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
            tap(first)
            tap(app.buttons["Later"])
            // Let the phone check its live marker before we trigger the reveal.
            XCTAssertTrue(talk.wait(for: \.label, toEqual: "Ada: 👍", timeout: 25))
            placeAfterGuess(from: "Ada")
            tap(app.buttons["Pass to Ada"])
            XCTAssertTrue(app.staticTexts["Watching live"].waitForExistence(timeout: 10))
        }
        for rotation in 2...10 {
            tap(place)
            if phone || rotation < 10 { tap(app.buttons[phone ? "Pass to Ben" : "Pass to Ada"]) }
        }
        tap(app.buttons["See Results"])
        XCTAssertTrue(app.buttons["Back to New Game"].waitForExistence(timeout: 5))
        XCTAssertFalse(talk.exists)
        let scores = app.staticTexts.matching(NSPredicate(format: "label ENDSWITH 'of 10 placed correctly'"))
        XCTAssertEqual(scores.count, 2)
        capture("Final standings")
    }
}
