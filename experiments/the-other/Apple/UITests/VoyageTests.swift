import XCTest

@MainActor final class VoyageTests: XCTestCase {
    private var app = XCUIApplication()

    override func setUp() async throws {
        #if !targetEnvironment(simulator)
        throw XCTSkip("These UI fixtures are exclusively for simulators.")
        #else
        continueAfterFailure = false
        app.launchArguments = ["-UITest", "-FreshFixture"]
        if name.contains("LargeText") {
            app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityExtraLarge"]
        }
        app.launch()
        XCUIDevice.shared.orientation = .portrait
        #endif
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
    private func find(_ key: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: key).firstMatch
    }
    private func visible(_ key: String, scroll: Bool = true) -> XCUIElement {
        let node = find(key)
        if !node.waitForExistence(timeout: 2), !scroll {
            XCTFail("Missing \(key)")
        }
        for _ in 0..<9 {
            if node.exists && node.isHittable && node.frame.midY > 50 && node.frame.midY < app.frame.height - 22 { return node }
            if !scroll { break }
            let center = app.frame.width > 790 && !app.navigationBars.firstMatch.exists ? 0.28 : 0.51
            let dir: CGFloat = node.exists && node.frame.minY < 40 && node.frame.height > 1 ? -1 : 1
            let start = app.coordinate(withNormalizedOffset: CGVector(dx: center, dy: dir == 1 ? 0.78 : 0.31))
            let end = app.coordinate(withNormalizedOffset: CGVector(dx: center, dy: dir == 1 ? 0.34 : 0.76))
            start.press(forDuration: 0.04, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.08)
        }
        if !node.exists || !node.isHittable {
            shot("Unexpected screen \(key)")
            XCTFail("Couldn’t reach \(key) · \(node.debugDescription.prefix(300))")
        }
        return node
    }
    private func tap(_ key: String) { visible(key).tap() }
    private func closeJournal() {
        if find("closeRoom").exists { tap("closeRoom") }
    }
    private func depart(fleet: Bool) {
        tap("newVoyage")
        tap(fleet ? "chooseFleet" : "chooseShoal")
        tap("acceptCharter")
        XCTAssertTrue(find("survey").waitForExistence(timeout: 5))
        shot("First briefing")
        tap("survey")
        if fleet { tap("both"); tap("target0") }
        else { tap("diplomatic") }
        tap("contact")
        XCTAssertTrue(find("observation").waitForExistence(timeout: 5))
    }
    private func send() {
        tap("preview")
        tap("send")
        XCTAssertTrue(find("call").waitForExistence(timeout: 5))
    }
    private func seal(_ order: String) {
        tap("call")
        tap("orders")
        tap("order\(order)")
        tap("reviewOrder")
        tap("seal")
    }
    private func returnHome() {
        if find("takeCargo").waitForExistence(timeout: 1.5) { tap("takeCargo") }
        tap("reveal")
        XCTAssertTrue(find("port").waitForExistence(timeout: 4))
        shot("Through their eyes")
        tap("port")
        tap("council")
        tap("motionProtect the witness")
        tap("rule")
        tap("nextLeg")
    }

    func testLargeTextAndJournal() {
        shot("Large type · title")
        tap("newVoyage")
        tap("chooseShoal")
        shot("Large type · charter")
        tap("acceptCharter")
        XCTAssertTrue(find("survey").waitForExistence(timeout: 5))
        shot("Large type · briefing")
        tap("journal")
        tap("shelfHow to Play")
        let query = visible("journalSearch")
        query.tap()
        query.typeText("restraint\n")
        XCTAssertTrue(app.staticTexts["First Signs · A level line held still"].waitForExistence(timeout: 5))
        shot("Large type · search")
        tap("Pin for comparison")
        tap("closeRoom")
        XCUIDevice.shared.orientation = .landscapeLeft
        shot("Large type · landscape")
        XCUIDevice.shared.orientation = .portrait
    }

    func testFleetVoyageAndFinal() {
        XCTAssertTrue(find("newVoyage").waitForExistence(timeout: 8))
        shot("The Others title")
        depart(fleet: true)
        shot("Orchard contact")
        send()
        tap("openGuide")
        tap("ask")
        XCTAssertTrue(find("prepareGuide").waitForExistence(timeout: 5))
        shot("Guide")
        closeJournal()
        tap("market")
        tap("reviewTrade")
        tap("propose")
        tap("confirmTrade")
        tap("closeRoom")
        seal("Drive")
        returnHome()
        tap("survey")
        tap("both")
        tap("target2")
        tap("contact")
        send()
        for _ in 1...3 { seal("Hooded") }
        returnHome()
        XCTAssertTrue(find("noGuide").waitForExistence(timeout: 5))
        tap("survey")
        tap("both")
        tap("target2")
        tap("contact")
        if !find("shelfAI Guide").exists { tap("journal") }
        tap("shelfAI Guide")
        XCTAssertTrue(find("guideUnavailable").waitForExistence(timeout: 5))
        XCTAssertFalse(find("ask").exists)
        shot("Unaided final")
        closeJournal()
        send()
        seal("Brace")
        returnHome()
        tap("finish")
        XCTAssertTrue(find("resume").waitForExistence(timeout: 5))
    }

    func testShoalDraftNoteAndResume() {
        depart(fleet: false)
        tap("formDraw")
        tap("stamp1")
        tap("stamp2")
        shot("Drawing")
        tap("note")
        let text = visible("feedbackText")
        text.tap()
        text.typeText("A gap in the circle")
        shot("Save while typing")
        tap("saveNote")
        XCTAssertTrue(app.staticTexts["A gap in the circle"].waitForExistence(timeout: 4))
        tap("closeNotes")
        app.terminate()
        app.launchArguments = ["-UITest"]
        app.launch()
        XCTAssertTrue(find("drawing").waitForExistence(timeout: 8))
        XCUIDevice.shared.orientation = .landscapeLeft
        shot("Drawing restored landscape")
        XCUIDevice.shared.orientation = .portrait
        send()
        tap("formFill in")
        XCTAssertFalse(visible("preview").isEnabled)
        let blank = visible("blank")
        blank.tap()
        blank.typeText("Tide")
        tap("blankDismiss")
        send()
        tap("pendingGift")
        tap("declineGift")
        tap("closeRoom")
        tap("formTalk")
        let draft = visible("draft")
        draft.tap()
        draft.typeText("What do you protect?")
        tap("draftDismiss")
        tap("preview")
        tap("keepEditing")
        XCTAssertEqual(find("draft").value as? String, "What do you protect?")
        tap("pause")
        tap("resume")
        XCTAssertEqual(find("draft").value as? String, "What do you protect?")
        tap("call")
        tap("extend")
        tap("formSigns")
        tap("preview")
        tap("send")
        XCTAssertTrue(find("reviewOrder").waitForExistence(timeout: 4))
    }
}
