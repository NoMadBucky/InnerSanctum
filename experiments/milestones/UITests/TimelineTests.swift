import XCTest

final class TimelineTests: XCTestCase {
    private func capture(_ name: String) {
        let image = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        image.name = name
        image.lifetime = .keepAlways
        add(image)
    }

    private func pickFreeCard(_ app: XCUIApplication, at index: Int = 0) {
        let choice = app.buttons["openingCard.\(index)"]
        XCTAssertTrue(choice.wait(for: \.isHittable, toEqual: true, timeout: 5))
        choice.tap()
        XCTAssertTrue(app.buttons["Draw First Card"].wait(for: \.isHittable, toEqual: true, timeout: 3))
    }

    private func skipIntroIfShown(_ app: XCUIApplication) {
        let skip = app.buttons["Skip Intro"]
        if skip.exists { skip.tap() }
        XCTAssertTrue(app.buttons["New Game"].waitForExistence(timeout: 5))
    }

    func testBrowseCollectionsFromHome() {
        let app = XCUIApplication()
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        if tablet { XCUIDevice.shared.orientation = .landscapeLeft }
        skipIntroIfShown(app)
        let pack = app.buttons["Play selected pack"]
        if pack.value as? String != "Classic Mix" {
            app.buttons["View All Packs"].tap()
            app.buttons["Classic Mix"].tap()
        }
        pack.swipeLeft()
        XCTAssertEqual(pack.value as? String, "World History")
        capture("World History at home")
        pack.swipeRight()
        XCTAssertEqual(pack.value as? String, "Classic Mix")
        app.buttons["Next collection"].tap()
        app.buttons["Next collection"].tap()
        XCTAssertEqual(pack.value as? String, "U.S. History")
        app.buttons["Previous collection"].tap()
        if tablet { XCUIDevice.shared.orientation = .portrait }
        XCTAssertEqual(pack.value as? String, "World History")
        app.buttons["High Scores"].tap()
        XCTAssertTrue(app.staticTexts["World History"].waitForExistence(timeout: 3))
        app.terminate()
        app.launch()
        skipIntroIfShown(app)
        XCTAssertEqual(pack.value as? String, "World History")
        app.buttons["New Game"].tap()
        XCTAssertTrue(app.staticTexts["World History"].waitForExistence(timeout: 3))
        app.buttons["Leave game"].tap()
        app.sheets.buttons["Leave game"].tap()
        pack.swipeRight()
        XCTAssertEqual(pack.value as? String, "Classic Mix")
    }

    func testDoubleTapStartsPackInSelectedMode() {
        let app = XCUIApplication()
        app.launch()
        skipIntroIfShown(app)
        let gallery = app.buttons["View All Packs"]
        XCTAssertTrue(gallery.wait(for: \.isHittable, toEqual: true, timeout: 5))
        defer { XCUIDevice.shared.orientation = .portrait }
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
        }
        let pack = app.buttons["Play selected pack"]
        let draw = app.buttons["Draw First Card"]
        pack.tap()
        XCTAssertFalse(app.navigationBars["Collections"].waitForExistence(timeout: 1))
        XCTAssertTrue(gallery.isHittable)
        capture("Choose a pack")
        gallery.tap()
        app.buttons["World History"].tap()
        XCTAssertTrue(pack.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertEqual(pack.value as? String, "World History")
        app.buttons["Standard"].tap()
        pack.doubleTap()
        pickFreeCard(app)
        XCTAssertTrue(app.staticTexts["World History"].exists)
        draw.tap()
        let guess = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Guess 1 of 10'")).firstMatch
        XCTAssertTrue(guess.waitForExistence(timeout: 3))
        app.buttons["Leave game"].tap()
        app.buttons.matching(identifier: "Leave game").allElementsBoundByIndex.last?.tap()

        app.buttons["Long Play"].tap()
        gallery.tap()
        let classic = app.buttons["Classic Mix"]
        XCTAssertTrue(classic.wait(for: \.isHittable, toEqual: true, timeout: 3))
        capture("All packs in Long Play")
        classic.doubleTap()
        pickFreeCard(app, at: 2)
        XCTAssertTrue(app.staticTexts["Classic Mix"].exists)
        draw.tap()
        XCTAssertTrue(app.staticTexts["3 misses left"].waitForExistence(timeout: 3))
    }

    func testSynthPackInBothModes() {
        let app = XCUIApplication()
        app.launch()
        skipIntroIfShown(app)
        let gallery = app.buttons["View All Packs"]
        XCTAssertTrue(gallery.wait(for: \.isHittable, toEqual: true, timeout: 5))
        defer { XCUIDevice.shared.orientation = .portrait }
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
        }
        let name = "Electronic Music & Synth History"
        let pack = app.buttons[name]
        func browse() {
            gallery.tap()
            XCTAssertTrue(app.navigationBars["Collections"].waitForExistence(timeout: 3))
            for _ in 0..<4 where !pack.isHittable { app.swipeUp(velocity: .slow) }
            XCTAssertTrue(pack.isHittable)
        }
        browse()
        capture("Synth gallery")
        pack.tap()
        let home = app.buttons["Play selected pack"]
        XCTAssertTrue(home.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertEqual(home.value as? String, name)
        capture("Synth home")
        home.doubleTap()
        let draw = app.buttons["Draw First Card"]
        pickFreeCard(app)
        XCTAssertTrue(app.staticTexts[name].exists)
        app.buttons["Learn More"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["Historical source"].waitForExistence(timeout: 3))
        app.buttons["Done"].tap()
        draw.tap()
        XCTAssertTrue(app.buttons["Place Here"].waitForExistence(timeout: 3))
        app.buttons["Leave game"].tap()
        app.buttons.matching(identifier: "Leave game").allElementsBoundByIndex.last?.tap()
        app.buttons["Long Play"].tap()
        browse()
        pack.doubleTap()
        pickFreeCard(app, at: 1)
        XCTAssertTrue(app.staticTexts[name].exists)
        draw.tap()
        XCTAssertTrue(app.staticTexts["3 misses left"].waitForExistence(timeout: 3))
        capture("Synth Long Play")
        app.buttons["Leave game"].tap()
        app.buttons.matching(identifier: "Leave game").allElementsBoundByIndex.last?.tap()
        gallery.tap()
        app.buttons["Classic Mix"].tap()
    }

    func testGovernmentStudyMaterialsAndRound() {
        let app = XCUIApplication()
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        if tablet { XCUIDevice.shared.orientation = .landscapeLeft }
        skipIntroIfShown(app)
        app.buttons["View All Packs"].tap()
        let pack = app.buttons["AP U.S. Government and Politics"]
        if !tablet { app.swipeUp() }
        XCTAssertTrue(pack.waitForExistence(timeout: 3))
        app.buttons["Options for AP U.S. Government and Politics"].tap()
        XCTAssertTrue(app.buttons["Download CSV"].waitForExistence(timeout: 3))
        pack.coordinate(withNormalizedOffset: CGVector(dx: 0.15, dy: 0.3)).tap()
        pack.tap()
        let materials = app.buttons["Subject materials"]
        XCTAssertTrue(materials.waitForExistence(timeout: 3))
        capture("Government home")
        materials.tap()
        XCTAssertTrue(app.staticTexts["Tuesday, May 4, 2027"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.descendants(matching: .any)["Exam guide and schedule"].exists)
        XCTAssertTrue(app.descendants(matching: .any)["Past questions, scoring and sample responses"].exists)
        capture("Government materials")
        let firstUnit = app.buttons["1. Foundations of American Democracy"]
        if !firstUnit.isHittable { app.swipeUp() }
        firstUnit.tap()
        let independence = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Declaration of Independence'")).firstMatch
        if !independence.isHittable { app.swipeUp() }
        independence.tap()
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'The Wealth of Nations'")).firstMatch.waitForExistence(timeout: 3))
        app.navigationBars["Learn More"].buttons["Done"].tap()
        app.navigationBars["Subject materials"].buttons["Done"].tap()
        app.buttons["New Game"].tap()
        pickFreeCard(app)
        capture("Government starting card")
        app.buttons["Draw First Card"].tap()
        XCTAssertTrue(app.buttons["Place Here"].waitForExistence(timeout: 3))
        XCTAssertFalse(app.staticTexts.matching(NSPredicate(format: "label MATCHES 'AP [1-5][.].*'")).firstMatch.exists)
        app.buttons["Leave game"].tap()
        app.buttons.matching(identifier: "Leave game").allElementsBoundByIndex.last?.tap()
        app.buttons["View All Packs"].tap()
        app.buttons["Classic Mix"].tap()
    }

    func testHowToPlayReturnsToMenu() {
        let app = XCUIApplication()
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
        }
        skipIntroIfShown(app)
        app.buttons["Long Play"].tap()
        app.buttons["How to Play"].tap()
        XCTAssertTrue(app.staticTexts["Combine packs"].waitForExistence(timeout: 10))
        capture("Lesson combine")
        XCTAssertTrue(app.staticTexts["Choose a mode"].waitForExistence(timeout: 8))
        if UIDevice.current.userInterfaceIdiom == .phone {
            app.buttons["Pause film"].tap()
            capture("Lesson modes")
            app.buttons["Resume film"].tap()
        }
        XCTAssertTrue(app.staticTexts["Your first card"].waitForExistence(timeout: 13))
        capture("First card lesson")
        XCTAssertTrue(app.staticTexts["The Moon landing"].waitForExistence(timeout: 9))
        XCTAssertTrue(app.staticTexts["Explore the story"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts["See Results"].waitForExistence(timeout: 7))
        // The home view may still exist behind the film's full-screen cover.
        XCTAssertTrue(app.buttons["Pause film"].waitForNonExistence(timeout: 9))
        XCTAssertTrue(app.buttons["New Game"].wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertTrue(app.buttons["Long Play"].isSelected)
    }

    func testTabletSignsScoreWithoutKeyboard() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Requires an iPad")
        let app = XCUIApplication()
        app.launchArguments = ["-lastGuessFixture"]
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        XCUIDevice.shared.orientation = .landscapeLeft
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        let rail = app.scrollViews["timeline"]
        let first = rail.buttons["tableCard.Fall_of_Constantinople"]
        XCTAssertEqual(first.frame.midX - rail.frame.midX, 133, accuracy: 1)
        capture("Long timeline")
        app.buttons["Place Here"].tap()
        let results = app.buttons["See Results"]
        expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: results)
        waitForExpectations(timeout: 5)
        results.tap()
        XCTAssertTrue(app.buttons["A"].waitForExistence(timeout: 4))
        app.buttons["A"].tap()
        app.buttons["B"].tap()
        app.buttons["Delete letter"].tap()
        app.buttons["C"].tap()
        XCTAssertFalse(app.buttons["Save Initials"].isEnabled)
        app.buttons["E"].tap()
        capture("Sign your score")
        app.buttons["Save Initials"].tap()
        XCTAssertTrue(app.staticTexts["10 of 10 placed correctly"].waitForExistence(timeout: 3))
        app.terminate()
        app.launch()
        skipIntroIfShown(app)
        app.buttons["High Scores"].tap()
        XCTAssertTrue(app.staticTexts["ACE"].firstMatch.waitForExistence(timeout: 3))
    }

    func testTabletRotationKeepsSelectedGap() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Requires an iPad")
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        XCUIDevice.shared.orientation = .landscapeLeft
        skipIntroIfShown(app)
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        XCTAssertTrue(app.buttons["Replay Intro"].isHittable)
        XCTAssertLessThan(app.buttons["Play selected pack"].frame.maxX, app.buttons["New Game"].frame.minX)
        capture("Home landscape")
        app.buttons["View All Packs"].tap()
        XCTAssertTrue(app.buttons["Milwaukee Brewers"].waitForExistence(timeout: 3))
        capture("Library landscape")
        app.buttons["Close"].tap()
        app.buttons["New Game"].tap()
        app.buttons["Later"].tap()
        let middle = app.staticTexts["Between 1215 and 1600"]
        XCTAssertTrue(middle.waitForExistence(timeout: 3))
        XCUIDevice.shared.orientation = .portrait
        XCTAssertGreaterThan(app.frame.height, app.frame.width)
        XCTAssertTrue(middle.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCUIDevice.shared.orientation = .landscapeRight
        XCTAssertTrue(middle.wait(for: \.isHittable, toEqual: true, timeout: 3))
        app.buttons["Place Here"].tap()
        XCTAssertTrue(app.staticTexts["Added to your timeline"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.buttons["Draw Next Card"].isHittable)
        capture("Placement landscape")

        // At the trailing edge, widening the viewport can silently move the
        // scroll offset one pocket back while the caption still says "End".
        app.buttons["Draw Next Card"].tap()
        app.buttons["Last"].tap()
        let end = app.staticTexts["End · After 1600"]
        XCTAssertTrue(end.waitForExistence(timeout: 3))
        XCUIDevice.shared.orientation = .portrait
        XCTAssertTrue(end.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(end.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertTrue(app.buttons["Place Here"].wait(for: \.isEnabled, toEqual: true, timeout: 3))
        let rail = app.scrollViews["timeline"]
        let last = rail.buttons["tableCard.Battle_of_Sekigahara"]
        XCTAssertEqual(rail.frame.midX - last.frame.midX, 133, accuracy: 1)
    }

    func testStarLakePatentDrawings() {
        let app = XCUIApplication()
        app.launchArguments = ["-patentFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        pickFreeCard(app)
        app.buttons["Learn More"].tap()
        XCTAssertTrue(app.staticTexts["22 November 1927"].waitForExistence(timeout: 3))
        let patent = app.buttons["Open original patent"]
        XCTAssertTrue(patent.waitForExistence(timeout: 5))
        let details = XCTAttachment(screenshot: app.screenshot())
        details.name = "Snowmobile"
        details.lifetime = .keepAlways
        add(details)
        patent.tap()
        XCTAssertTrue(app.navigationBars["US 1,650,334"].waitForExistence(timeout: 4))
        app.navigationBars["US 1,650,334"].buttons["Done"].tap()
        XCTAssertTrue(patent.waitForExistence(timeout: 3))
    }

    func testCombinePacks() {
        let app = XCUIApplication()
        app.launch()
        skipIntroIfShown(app)
        app.buttons["View All Packs"].tap()
        app.buttons["Combine"].tap()
        XCTAssertTrue(app.navigationBars["Combine"].waitForExistence(timeout: 3))
        app.buttons["Deselect all"].tap()
        XCTAssertFalse(app.buttons["Use 0 packs"].isEnabled)
        app.buttons["Select all"].tap()
        XCTAssertTrue(app.buttons["Use 14 packs"].isEnabled)
        XCTAssertTrue(app.buttons["AP U.S. Government and Politics"].isSelected)
        // The list creates the lower rows only as they scroll into view.
        app.swipeUp()
        XCTAssertTrue(app.buttons["Electronic Music & Synth History"].isSelected)
        XCTAssertTrue(app.buttons["UW–Madison History"].isSelected)
        XCTAssertTrue(app.buttons["Badgers Sports History"].isSelected)
        app.swipeDown()
        app.buttons["Deselect all"].tap()
        app.swipeUp()
        let brewers = app.buttons["Milwaukee Brewers"]
        XCTAssertTrue(brewers.waitForExistence(timeout: 3))
        brewers.tap()
        XCTAssertFalse(app.buttons["Use 1 pack"].isEnabled)
        app.buttons["Milwaukee Bucks"].tap()
        app.buttons["Use 2 packs"].tap()
        let home = app.buttons["Play selected pack"]
        XCTAssertEqual(home.value as? String, "Combined · 2 packs Milwaukee Brewers · Milwaukee Bucks")
        home.swipeLeft()
        XCTAssertEqual(home.value as? String, "Classic Mix")
        app.buttons["View All Packs"].tap()
        XCTAssertTrue(app.buttons["Combined · 2 packs"].waitForExistence(timeout: 3))
        app.buttons["Close"].tap()
        home.swipeRight()
        XCTAssertEqual(home.value as? String, "Combined · 2 packs Milwaukee Brewers · Milwaukee Bucks")
        app.buttons["New Game"].tap()
        pickFreeCard(app)
        app.buttons["Leave game"].tap()
        app.sheets.buttons["Leave game"].tap()
        app.buttons["View All Packs"].tap()
        app.buttons["Classic Mix"].tap()
    }

    func testCreatePackFromDraft() {
        continueAfterFailure = false
        let app = XCUIApplication()
        let name = "QA Pack \(UUID().uuidString.prefix(6))"
        app.launch()
        skipIntroIfShown(app)
        app.buttons["View All Packs"].tap()
        app.buttons["Create Pack"].tap()
        let packName = app.textFields["Pack name"]
        XCTAssertTrue(packName.waitForExistence(timeout: 3))
        packName.tap()
        packName.typeText(name)
        app.buttons["Paste CSV Draft"].tap()
        let draft = app.textViews["Draft CSV"]
        XCTAssertTrue(draft.waitForExistence(timeout: 3))
        draft.tap()
        let csv = "Date,Milestone\n" + (1900...1909).map { "\($0),Event \($0)" }.joined(separator: "\n")
        draft.typeText(csv)
        app.buttons["Add to Draft"].tap()

        let save = app.buttons["Save Pack"]
        XCTAssertTrue(save.waitForExistence(timeout: 3))
        save.tap()
        let problem = app.alerts["Pack could not be saved"]
        XCTAssertTrue(problem.waitForExistence(timeout: 3))
        problem.buttons["OK"].tap()
        app.buttons["Add Milestone"].tap()
        let date = app.textFields["Date"]
        XCTAssertTrue(date.waitForExistence(timeout: 3))
        date.tap()
        date.typeText("c. 2560 BCE")
        let title = app.descendants(matching: .any)["milestoneTitle"]
        title.tap()
        title.typeText("A pyramid takes shape")
        app.navigationBars["Milestone"].buttons["Done"].tap()
        save.tap()

        let pack = app.buttons[name]
        XCTAssertTrue(pack.waitForExistence(timeout: 3))
        app.buttons["Close"].tap()
        app.terminate()
        app.launch()
        skipIntroIfShown(app)
        XCTAssertEqual(app.buttons["Play selected pack"].value as? String, name)
        app.buttons["New Game"].tap()
        pickFreeCard(app)
        XCTAssertTrue(app.staticTexts[name].exists)

        app.buttons["Leave game"].tap()
        app.buttons.matching(identifier: "Leave game").allElementsBoundByIndex.last?.tap()
        app.buttons["View All Packs"].tap()
        app.buttons["Options for \(name)"].tap()
        app.buttons["Delete"].tap()
        app.buttons["Delete \(name)"].tap()
        XCTAssertTrue(pack.waitForNonExistence(timeout: 3))
    }

    func testPackHasItsOwnTimelineAndSource() {
        let app = XCUIApplication()
        app.launch()
        skipIntroIfShown(app)
        app.buttons["View All Packs"].tap()
        let pack = app.buttons["Green Bay Packers"]
        if !pack.isHittable { app.swipeUp() }
        XCTAssertTrue(pack.waitForExistence(timeout: 3))
        app.buttons["Options for Green Bay Packers"].tap()
        XCTAssertTrue(app.buttons["Download CSV"].waitForExistence(timeout: 3))
        pack.coordinate(withNormalizedOffset: CGVector(dx: 0.15, dy: 0.3)).tap()
        pack.tap()
        XCTAssertTrue(app.buttons["New Game"].waitForExistence(timeout: 3))
        app.buttons["New Game"].tap()
        XCTAssertTrue(app.staticTexts["Green Bay Packers"].waitForExistence(timeout: 3))
        pickFreeCard(app)
        app.buttons["Learn More"].tap()
        XCTAssertTrue(app.descendants(matching: .any)["Historical source"].waitForExistence(timeout: 3))
        XCTAssertFalse(app.staticTexts["Wikipedia"].exists)
        app.buttons["Done"].tap()
        app.buttons["Draw First Card"].tap()
        XCTAssertTrue(app.staticTexts["Gap 1 of 2"].exists)
        app.buttons["Later"].tap()
        XCTAssertTrue(app.staticTexts["Gap 2 of 2"].waitForExistence(timeout: 3))
        app.buttons["Place Here"].tap()
        let next = app.buttons["Draw Next Card"]
        expectation(for: NSPredicate(format: "isEnabled == true"), evaluatedWith: next)
        waitForExpectations(timeout: 5)
        XCTAssertTrue(app.staticTexts["ghost"].exists || app.staticTexts["Added to your timeline"].exists)
        app.buttons["Leave game"].tap()
        app.sheets.buttons["Leave game"].tap()
        app.buttons["View All Packs"].tap()
        app.buttons["Classic Mix"].tap()
    }

    func testReplayingIntroReturnsToSelectedMode() {
        let app = XCUIApplication()
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
        }
        skipIntroIfShown(app)
        app.buttons["Long Play"].tap()
        let start = ContinuousClock.now
        app.buttons["Replay Intro"].tap()
        // Let the film's end notification dismiss the replay.
        let skip = app.buttons["Skip Intro"]
        XCTAssertTrue(skip.waitForExistence(timeout: 3))
        XCTAssertTrue(skip.waitForNonExistence(timeout: 34))
        XCTAssertGreaterThanOrEqual(start.duration(to: .now), .seconds(29))
        XCTAssertTrue(app.buttons["New Game"].wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertTrue(app.buttons["Long Play"].isSelected)
    }

    func testReturningPlayerLaunchPreference() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launch()
        skipIntroIfShown(app)
        let settings = app.buttons["Settings"]
        let playIntro = app.switches["Play Intro on Every Launch"]
        let done = app.navigationBars["Settings"].buttons["Done"]
        let skip = app.buttons["Skip Intro"]
        let newGame = app.buttons["New Game"]

        settings.tap()
        XCTAssertTrue(playIntro.waitForExistence(timeout: 3))
        // SwiftUI exposes the whole row as the switch. Tap the control on the trailing side.
        let switchControl = playIntro.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 0.5))
            .withOffset(CGVector(dx: -36, dy: 0))
        if playIntro.value as? String == "0" { switchControl.tap() }
        XCTAssertEqual(playIntro.value as? String, "1")
        done.tap()
        XCTAssertTrue(newGame.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertFalse(skip.exists)

        app.terminate()
        app.launch()
        XCTAssertTrue(skip.waitForExistence(timeout: 5))
        skip.tap()
        XCTAssertTrue(settings.wait(for: \.isHittable, toEqual: true, timeout: 3))
        settings.tap()
        XCTAssertTrue(playIntro.waitForExistence(timeout: 3))
        XCTAssertEqual(playIntro.value as? String, "1")
        switchControl.tap()
        XCTAssertEqual(playIntro.value as? String, "0")
        done.tap()

        app.terminate()
        app.launch()
        XCTAssertTrue(newGame.waitForExistence(timeout: 5))
        XCTAssertFalse(skip.exists)
    }

    func testInteriorMissCentersBetweenVisibleCardEdges() {
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        app.buttons["Place Here"].tap() // Before both, instead of between them.
        XCTAssertTrue(app.staticTexts["ghost"].waitForExistence(timeout: 5))
        let board = app.scrollViews["timeline"]
        let left = board.buttons["tableCard.Magna_Carta"]
        let right = board.buttons["tableCard.Battle_of_Sekigahara"]
        let centered = NSPredicate { _, _ in
            guard left.isHittable, right.isHittable else { return false }
            let midpoint = (left.frame.maxX + right.frame.minX) / 2
            return abs(midpoint - board.frame.midX) <= 1
        }
        expectation(for: centered, evaluatedWith: board)
        waitForExpectations(timeout: 4)
    }

    func testPickFreeCardStartsTimeline() {
        let app = XCUIApplication()
        app.launchArguments = ["-firstGuessFixture"]
        app.launch()
        skipIntroIfShown(app)
        let play = app.buttons["New Game"]
        XCTAssertTrue(play.wait(for: \.isHittable, toEqual: true, timeout: 5))
        defer { XCUIDevice.shared.orientation = .portrait }
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .landscapeLeft
        }
        play.tap()
        let choices = (0..<3).map { app.buttons["openingCard.\($0)"] }
        XCTAssertTrue(choices[0].wait(for: \.isHittable, toEqual: true, timeout: 5))
        let titles = choices.map(\.label)
        XCTAssertEqual(titles, ["Germany adds Berlin techno culture to its heritage inventory",
                                "Black Coffee wins a Grammy for Subconsciously",
                                "The MIDI Association releases the core MIDI 2.0 specifications"])
        XCTAssertFalse(app.buttons["Draw First Card"].exists)
        XCTAssertFalse(app.buttons["Learn More"].exists)
        XCTAssertFalse(app.staticTexts["2022"].exists)
        XCTAssertFalse(app.buttons["Place Here"].exists)
        capture("Pick your free card")
        if UIDevice.current.userInterfaceIdiom == .pad {
            XCUIDevice.shared.orientation = .portrait
            XCTAssertEqual(choices.map(\.label), titles)
            capture("Free choices after rotation")
            XCUIDevice.shared.orientation = .landscapeRight
        }
        pickFreeCard(app, at: 1)
        XCTAssertFalse(choices[0].exists)
        let start = app.buttons["startingPoint"]
        XCTAssertTrue(start.label.contains("2022"))
        XCTAssertTrue(start.label.contains(titles[1]))
        XCTAssertFalse(app.buttons["Place Here"].exists)
        capture("Free card on timeline")
        start.tap()
        XCTAssertTrue(app.staticTexts["2022"].waitForExistence(timeout: 3))
        app.buttons["Done"].tap()
        app.buttons["Draw First Card"].tap()
        let rail = app.scrollViews["timeline"]
        let anchorID = "tableCard.csv:2022"
        let slot = rail.buttons["Select gap 1"]
        let ticket = rail.buttons["Confirm placement"]
        XCTAssertTrue(app.staticTexts["Gap 1 of 2"].waitForExistence(timeout: 3))
        XCTAssertTrue(rail.buttons[anchorID].isHittable)
        XCTAssertFalse(ticket.exists)
        let clue = app.descendants(matching: .any)["drawnCard"]
        XCTAssertTrue(clue.label.contains(titles[0]))
        XCTAssertFalse(clue.label.contains("2024"))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Guess 1 of 10'")).firstMatch.exists)
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label ENDSWITH '0 correct'")).firstMatch.exists)
        let later = rail.buttons["Select gap 2"]
        XCTAssertTrue(rail.frame.contains(slot.frame))
        XCTAssertTrue(rail.frame.contains(later.frame))
        capture("First guess")
        slot.tap()
        XCTAssertTrue(ticket.waitForExistence(timeout: 3))
        XCTAssertLessThan(ticket.frame.midX, rail.buttons[anchorID].frame.minX)
        XCTAssertFalse(app.buttons["Draw Next Card"].exists)
        capture("Tap to preview")
        later.doubleTap()
        XCTAssertTrue(app.staticTexts["Added to your timeline"].waitForExistence(timeout: 4))
        XCTAssertTrue(rail.buttons["tableCard.csv:2024"].isHittable)
        app.buttons["Draw Next Card"].tap()
        XCTAssertTrue(app.staticTexts["Between 2022 and 2024"].waitForExistence(timeout: 3))
    }

    func testFreeCardInLongPlay() {
        let app = XCUIApplication()
        app.launch()
        skipIntroIfShown(app)
        app.buttons["Long Play"].tap()
        app.buttons["New Game"].tap()
        pickFreeCard(app, at: 2)
        app.buttons["Draw First Card"].tap()
        let rail = app.scrollViews["timeline"]
        XCTAssertTrue(app.staticTexts["3 misses left"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["Gap 1 of 2"].exists)
        XCTAssertTrue(app.buttons["Place Here"].isEnabled)
        let ticket = rail.buttons["Confirm placement"]
        XCTAssertFalse(ticket.exists)
        rail.buttons["Select gap 2"].tap()
        XCTAssertTrue(ticket.waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["3 misses left"].exists)
        XCTAssertFalse(app.buttons["Draw Next Card"].exists)

        // Change sides by dragging, then confirm at the original drop point.
        let earlier = rail.buttons["Select gap 1"]
        let drop = rail.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.55))
            .withOffset(CGVector(dx: earlier.frame.midX - rail.frame.midX, dy: 0))
        let clue = app.descendants(matching: .any)["drawnCard"]
        clue.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
            .press(forDuration: 0.1, thenDragTo: drop)
        XCTAssertTrue(app.staticTexts["Gap 1 of 2"].waitForExistence(timeout: 3))
        XCTAssertTrue(ticket.frame.contains(drop.screenPoint))
        drop.doubleTap()
        XCTAssertTrue(app.buttons["Draw Next Card"].wait(for: \.isEnabled, toEqual: true, timeout: 5))
        app.buttons["Draw Next Card"].tap()
        XCTAssertTrue(app.buttons["Place Here"].wait(for: \.isEnabled, toEqual: true, timeout: 3))
    }

    func testDoubleTapPlacesInOffCenterGap() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Two fully visible gaps")
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        let rail = app.scrollViews["timeline"]
        let middle = rail.buttons["Select gap 2"]
        XCTAssertTrue(middle.wait(for: \.isHittable, toEqual: true, timeout: 3))
        XCTAssertGreaterThan(middle.frame.midX, rail.frame.midX)
        middle.tap()
        XCTAssertTrue(rail.buttons["Confirm placement"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.staticTexts["Between 1215 and 1600"].isHittable)
        rail.buttons["Select gap 1"].tap()
        XCTAssertTrue(app.staticTexts["Beginning · Before 1215"].waitForExistence(timeout: 3))
        XCTAssertFalse(app.buttons["Draw Next Card"].exists)
        middle.doubleTap()
        XCTAssertTrue(app.staticTexts["Added to your timeline"].waitForExistence(timeout: 4))
        let placed = rail.buttons["tableCard.Fall_of_Constantinople"]
        XCTAssertEqual(placed.frame.midX, rail.frame.midX, accuracy: 1)
        capture("Double-tap between two dates")
        app.buttons["Draw Next Card"].tap()
        rail.buttons["Select gap 1"].doubleTap()
        XCTAssertTrue(app.staticTexts["ghost"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["End · After 1600"].isHittable)
    }

    func testDragSelectsGapUntilConfirmed() {
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        skipIntroIfShown(app)
        let play = app.buttons["New Game"]
        XCTAssertTrue(play.wait(for: \.isHittable, toEqual: true, timeout: 5))
        defer { XCUIDevice.shared.orientation = .portrait }
        let tablet = UIDevice.current.userInterfaceIdiom == .pad
        if tablet { XCUIDevice.shared.orientation = .landscapeLeft }
        play.tap()
        let card = app.descendants(matching: .any)["drawnCard"]
        let rail = app.scrollViews["timeline"]
        let place = app.buttons["Place Here"]
        let ticket = rail.buttons["Confirm placement"]
        XCTAssertTrue(card.waitForExistence(timeout: 3))
        XCTAssertFalse(ticket.exists)
        let start = card.coordinate(withNormalizedOffset: CGVector(dx: 0.3, dy: 0.4))
        let middle = rail.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.55))
        let next = middle.withOffset(CGVector(dx: tablet ? 266 : rail.frame.width * 0.42, dy: 0))
        start.press(forDuration: 0.1, thenDragTo: next)
        let between = app.staticTexts["Between 1215 and 1600"]
        XCTAssertTrue(between.waitForExistence(timeout: 3))
        XCTAssertTrue(place.wait(for: \.isEnabled, toEqual: true, timeout: 3))
        ticket.tap()
        XCTAssertTrue(place.isEnabled)
        XCTAssertFalse(app.buttons["Draw Next Card"].exists)
        XCTAssertFalse(rail.buttons["tableCard.Fall_of_Constantinople"].exists)
        capture("Unconfirmed drop")

        // A second drag released outside the timeline cancels. Both
        // selection methods still work before the score is committed.
        start.press(forDuration: 0.1, thenDragTo: start.withOffset(CGVector(dx: 65, dy: 20)))
        XCTAssertTrue(between.isHittable)
        app.buttons["Earlier"].tap()
        XCTAssertTrue(app.staticTexts["Beginning · Before 1215"].isHittable)
        start.press(forDuration: 0.1, thenDragTo: next)
        XCTAssertTrue(between.waitForExistence(timeout: 3))
        ticket.doubleTap()
        XCTAssertTrue(app.staticTexts["Added to your timeline"].waitForExistence(timeout: 3))
        app.buttons["Draw Next Card"].tap()
        XCTAssertFalse(ticket.exists)
        XCTAssertTrue(app.buttons["Place Here"].isEnabled)

        // This draw belongs at the end. Drop in the current pocket to
        // verify the in-place miss still guides us to the correct gap.
        start.press(forDuration: 0.1, thenDragTo: middle)
        place.tap()
        XCTAssertTrue(app.staticTexts["ghost"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.staticTexts["End · After 1600"].isHittable)
    }

    func testHoldingCardAtEdgeScrollsToHiddenGaps() {
        let app = XCUIApplication()
        app.launchArguments = ["-lastGuessFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        let rail = app.scrollViews["timeline"]
        let card = app.descendants(matching: .any)["drawnCard"]
        let start = card.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        let right = rail.coordinate(withNormalizedOffset: CGVector(dx: 0.95, dy: 0.55))
        start.press(forDuration: 0.1, thenDragTo: right, withVelocity: .default, thenHoldForDuration: 1.5)
        XCTAssertTrue(app.buttons["Place Here"].wait(for: \.isEnabled, toEqual: true, timeout: 3))
        XCTAssertTrue(app.buttons["First"].isEnabled)
        let first = rail.buttons["tableCard.Fall_of_Constantinople"]
        XCTAssertTrue(!first.exists || first.frame.maxX <= rail.frame.minX)
        capture("Scrolled during drag")
        let left = rail.coordinate(withNormalizedOffset: CGVector(dx: 0.05, dy: 0.55))
        start.press(forDuration: 0.1, thenDragTo: left, withVelocity: .default, thenHoldForDuration: 2.5)
        XCTAssertTrue(app.staticTexts["Beginning · Before 1453"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.buttons["Place Here"].isEnabled)
        XCTAssertFalse(app.buttons["First"].isEnabled)
    }

    func testPartialSlideSettlesOnAPocket() {
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        let rail = app.scrollViews["timeline"]
        let start = rail.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.5))
        let end = start.withOffset(CGVector(dx: -160, dy: 0))
        start.press(forDuration: 0.1, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.5)
        XCTAssertTrue(app.buttons["Place Here"].wait(for: \.isEnabled, toEqual: true, timeout: 3))
        XCTAssertTrue(app.staticTexts["Between 1215 and 1600"].isHittable)
        let left = rail.buttons["tableCard.Magna_Carta"]
        let right = rail.buttons["tableCard.Battle_of_Sekigahara"]
        XCTAssertEqual((left.frame.maxX + right.frame.minX) / 2, rail.frame.midX, accuracy: 1)
    }

    func testFirstCorrectPlacementAllowsNextDraw() {
        let app = XCUIApplication()
        app.launchArguments = ["-firstGuessFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["Rules"].tap()
        XCTAssertTrue(app.navigationBars["Rules"].exists)
        app.buttons["Done"].tap()
        app.buttons["New Game"].tap()
        pickFreeCard(app)
        let openingID = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'tableCard.'"))
            .firstMatch.identifier
        app.buttons["Learn More"].tap()
        XCTAssertTrue(app.navigationBars["Learn More"].exists)
        app.buttons["Done"].tap()
        let table = app.scrollViews["timeline"]
        app.buttons["Draw First Card"].tap()
        app.buttons["Place Here"].tap()
        let next = app.buttons["Draw Next Card"]
        XCTAssertTrue(next.waitForExistence(timeout: 3))
        XCTAssertTrue(next.isEnabled)
        table.swipeLeft()
        let anchor = table.buttons[openingID]
        if !anchor.isHittable { table.swipeLeft() }
        XCTAssertTrue(anchor.isHittable)
        anchor.tap()
        XCTAssertTrue(app.navigationBars["Learn More"].exists)
        app.buttons["Done"].tap()
        next.tap()
        XCTAssertTrue(app.staticTexts["Guess 2 of 10  ·  1 correct"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.buttons["Place Here"].isEnabled)
    }

    func testMissAcrossFullTable() {
        let app = XCUIApplication()
        app.launchArguments = ["-lastGuessFixture"]
        app.launch()
        skipIntroIfShown(app)
        app.buttons["New Game"].tap()
        XCTAssertTrue(app.staticTexts["Guess 10 of 10  ·  9 correct"].waitForExistence(timeout: 5))
        let timeline = app.scrollViews["timeline"]
        timeline.swipeLeft()
        XCTAssertTrue(app.buttons["First"].isEnabled)
        app.buttons["Last"].tap()
        XCTAssertTrue(app.staticTexts["Gap 11 of 11"].isHittable)
        XCTAssertTrue(app.buttons["Place Here"].wait(for: \.isEnabled, toEqual: true, timeout: 3))
        app.buttons["Place Here"].tap()
        let ghost = app.staticTexts["ghost"]
        XCTAssertTrue(ghost.waitForExistence(timeout: 4))
        expectation(for: NSPredicate(format: "hittable == true"), evaluatedWith: ghost)
        waitForExpectations(timeout: 4)
        XCTAssertTrue(ghost.label.contains("1215"))
        XCTAssertTrue(app.staticTexts["Beginning · Before 1453"].isHittable)
        app.buttons["See Results"].tap()
        let initials = app.textFields["Three initials"]
        XCTAssertTrue(initials.waitForExistence(timeout: 3))
        initials.tap()
        initials.typeText("ace")
        app.buttons["Save Initials"].tap()
        XCTAssertTrue(app.staticTexts["9 of 10 placed correctly"].exists)
        app.buttons["High Scores"].tap()
        XCTAssertTrue(app.staticTexts["ACE"].firstMatch.exists)
        XCTAssertTrue(app.staticTexts["9/10"].firstMatch.exists)
        app.terminate()
        app.launch()
        skipIntroIfShown(app)
        app.buttons["High Scores"].tap()
        XCTAssertTrue(app.staticTexts["9/10"].firstMatch.exists)
    }
}
