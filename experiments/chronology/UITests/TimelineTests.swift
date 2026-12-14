import XCTest

final class TimelineTests: XCTestCase {
    func testTabletRotationKeepsSelectedGap() throws {
        try XCTSkipUnless(UIDevice.current.userInterfaceIdiom == .pad, "Requires an iPad")
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        defer { XCUIDevice.shared.orientation = .portrait }
        XCUIDevice.shared.orientation = .landscapeLeft
        app.buttons["Skip Intro"].tap()
        XCTAssertGreaterThan(app.frame.width, app.frame.height)
        XCTAssertTrue(app.buttons["Replay Intro"].isHittable)
        XCTAssertLessThan(app.buttons["Collections"].frame.maxY, app.buttons["New Game"].frame.minY)
        let home = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        home.name = "Home landscape"
        home.lifetime = .keepAlways
        add(home)
        app.buttons["New Game"].tap()
        app.buttons["Later"].tap()
        let middle = app.staticTexts["Between 1215 and 1600"]
        XCTAssertTrue(middle.waitForExistence(timeout: 3))
        XCUIDevice.shared.orientation = .portrait
        XCTAssertGreaterThan(app.frame.height, app.frame.width)
        XCTAssertTrue(middle.isHittable)
        XCUIDevice.shared.orientation = .landscapeRight
        XCTAssertTrue(middle.isHittable)
        app.buttons["Place Here"].tap()
        XCTAssertTrue(app.staticTexts["Added to your timeline"].waitForExistence(timeout: 4))
        XCTAssertTrue(app.buttons["Draw Next Card"].isHittable)
        let game = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        game.name = "Placement landscape"
        game.lifetime = .keepAlways
        add(game)
    }

    func testStarLakePatentDrawings() {
        let app = XCUIApplication()
        app.launchArguments = ["-patentFixture"]
        app.launch()
        app.buttons["Skip Intro"].tap()
        app.buttons["New Game"].tap()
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
        app.buttons["Skip Intro"].tap()
        app.buttons["Collections"].tap()
        app.buttons["Combine"].tap()
        XCTAssertTrue(app.navigationBars["Combine"].waitForExistence(timeout: 3))
        app.buttons["Deselect all"].tap()
        XCTAssertFalse(app.buttons["Use 0 packs"].isEnabled)
        app.buttons["Select all"].tap()
        XCTAssertTrue(app.buttons["Use 12 packs"].isEnabled)
        XCTAssertTrue(app.buttons["UW–Madison History"].isSelected)
        XCTAssertTrue(app.buttons["Badgers Sports History"].isSelected)
        app.buttons["Deselect all"].tap()
        app.swipeUp()
        let brewers = app.buttons["Milwaukee Brewers"]
        XCTAssertTrue(brewers.waitForExistence(timeout: 3))
        brewers.tap()
        XCTAssertFalse(app.buttons["Use 1 pack"].isEnabled)
        app.buttons["Milwaukee Bucks"].tap()
        app.buttons["Use 2 packs"].tap()
        XCTAssertTrue(app.staticTexts["Combined · 2 packs"].waitForExistence(timeout: 3)
                      || app.buttons["Collections"].value as? String == "Combined · 2 packs Milwaukee Brewers · Milwaukee Bucks")
        app.buttons["New Game"].tap()
        XCTAssertTrue(app.buttons["Draw First Card"].waitForExistence(timeout: 3))
        app.buttons["Leave game"].tap()
        app.sheets.buttons["Leave game"].tap()
        app.buttons["Collections"].tap()
        app.buttons["Classic Mix"].tap()
    }

    func testPackHasItsOwnTimelineAndSource() {
        let app = XCUIApplication()
        app.launch()
        app.buttons["Skip Intro"].tap()
        app.buttons["Collections"].tap()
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
        app.buttons["Collections"].tap()
        app.buttons["Classic Mix"].tap()
    }

    func testReplayingIntroReturnsToSelectedMode() {
        let app = XCUIApplication()
        app.launch()
        app.buttons["Skip Intro"].tap()
        app.buttons["Long Play"].tap()
        app.buttons["Replay Intro"].tap()
        app.buttons["Skip Intro"].tap()
        XCTAssertTrue(app.buttons["New Game"].waitForExistence(timeout: 3))
        XCTAssertTrue(app.buttons["Long Play"].isSelected)
    }

    func testInteriorMissCentersBetweenVisibleCardEdges() {
        let app = XCUIApplication()
        app.launchArguments = ["-interiorMissFixture"]
        app.launch()
        app.buttons["Skip Intro"].tap()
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

    func testFirstCorrectPlacementAllowsNextDraw() {
        let app = XCUIApplication()
        app.launchArguments = ["-firstGuessFixture"]
        app.launch()
        app.buttons["Skip Intro"].tap()
        app.buttons["Rules"].tap()
        XCTAssertTrue(app.navigationBars["Rules"].exists)
        app.buttons["Done"].tap()
        app.buttons["New Game"].tap()
        let openingID = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'tableCard.'"))
            .firstMatch.identifier
        app.buttons["Learn More"].tap()
        XCTAssertTrue(app.navigationBars["Learn More"].exists)
        app.buttons["Done"].tap()
        app.buttons["Draw First Card"].tap()
        app.buttons["Place Here"].tap()
        let next = app.buttons["Draw Next Card"]
        XCTAssertTrue(next.waitForExistence(timeout: 3))
        XCTAssertTrue(next.isEnabled)
        let table = app.scrollViews["timeline"]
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
        app.buttons["Skip Intro"].tap()
        app.buttons["New Game"].tap()
        XCTAssertTrue(app.staticTexts["Guess 10 of 10  ·  9 correct"].waitForExistence(timeout: 5))
        let timeline = app.scrollViews["timeline"]
        timeline.swipeLeft()
        XCTAssertTrue(app.buttons["First"].isEnabled)
        app.buttons["Last"].tap()
        XCTAssertTrue(app.staticTexts["Gap 11 of 11"].isHittable)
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
        app.buttons["Skip Intro"].tap()
        app.buttons["High Scores"].tap()
        XCTAssertTrue(app.staticTexts["9/10"].firstMatch.exists)
    }
}
