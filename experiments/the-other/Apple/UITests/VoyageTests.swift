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
            app.launchArguments.append("-LargeText")
        }
        app.launch()
        XCUIDevice.shared.orientation = .portrait
        #endif
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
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
            let inRoom = app.navigationBars.firstMatch.exists
            let pad = find("drawing")
            let center: CGFloat
            if !inRoom && pad.exists {
                // Inking consumes every one-finger drag inside the pad.
                center = max(8, pad.frame.minX - 9) / app.frame.width
            } else {
                center = app.frame.width > 790 && !inRoom ? 0.28 : 0.51
            }
            let dir: CGFloat = node.exists && node.frame.minY < 100 && node.frame.height > 1 ? -1 : 1
            let start = app.coordinate(withNormalizedOffset: CGVector(dx: center, dy: dir == 1 ? 0.76 : 0.31))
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
    private func rotate(_ target: UIDeviceOrientation) {
        let previous = app.frame
        XCUIDevice.shared.orientation = target
        let newFrame = CGRect(x: 0, y: 0, width: previous.height, height: previous.width)
        XCTAssertTrue(app.wait(for: \.frame, toEqual: newFrame, timeout: 6))
        XCTAssertTrue(find("journal").wait(for: \.isHittable, toEqual: true, timeout: 6))
    }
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
        XCTAssertFalse(find("closeSidebar").exists)
        tap("journal")
        tap("shelfHow to Play")
        let query = visible("journalSearch")
        query.tap()
        query.typeText("restraint\n")
        _ = visible("Pin for comparison")
        XCTAssertTrue(app.staticTexts["First Signs · A level line held still"].waitForExistence(timeout: 5))
        shot("Large type · search")
        tap("Pin for comparison")
        tap("closeRoom")
        rotate(.landscapeLeft)
        shot("Large type · landscape")
        rotate(.portrait)
    }

    func testDeviceCheckDoesNotStartAVoyage() {
        tap("settings")
        tap("deviceCheck")
        XCTAssertTrue(find("checkResult").waitForExistence(timeout: 32))
        let result = visible("checkResult")
        XCTAssertTrue(result.label.hasPrefix("0 of 4"))
        XCTAssertTrue(find("speechResult").exists)
        XCTAssertFalse(find("stopRecording").exists)
        shot("Offline device check")
        tap("endCheck")
        XCTAssertTrue(find("newVoyage").waitForExistence(timeout: 5))
        XCTAssertFalse(find("resume").exists)
        tap("settings")
        XCTAssertTrue(find("openNotebook").label.contains("0"))
        tap("closeRoom")
    }

    func testSpeechCheckKeepsPrivateDraft() {
        depart(fleet: false)
        tap("formTalk")
        // A local recogniser inserted "own" and dropped "is" in one synthetic trial.
        let privateDraft = "My own instrument count secret"
        let draft = visible("draft")
        draft.tap()
        draft.typeText(privateDraft)
        tap("draftDismiss")
        tap("settings")
        XCTAssertFalse(find("deviceCheck").exists)
        tap("speechCheck")
        XCTAssertTrue(find("checkResult").waitForExistence(timeout: 32))
        let result = visible("checkResult")
        XCTAssertTrue(result.label.contains("test phrase") || result.label.contains("No local English transcriber"))
        let noSpeech = result.label.contains("No local English transcriber")
        XCTAssertFalse(result.label.contains(privateDraft))
        XCTAssertFalse(find("stopRecording").exists)
        XCTAssertFalse(app.staticTexts["My Guide"].exists)
        shot("Speech only")
        tap("endCheck")
        XCTAssertEqual(find("draft").value as? String, privateDraft)
        XCTAssertTrue(find("dictate").exists)
        XCTAssertFalse(find("call").exists)
        if noSpeech {
            tap("dictate")
            XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'No local English transcriber'"))
                .firstMatch.waitForExistence(timeout: 5))
            XCTAssertFalse(find("stopRecording").exists)
            XCTAssertEqual(find("draft").value as? String, privateDraft)
        }
        app.terminate()
        app.launchArguments = ["-UITest"]
        app.launchEnvironment = ["OTHERS_CHECK_SPEECH": "1"]
        app.launch()
        XCTAssertTrue(find("checkResult").waitForExistence(timeout: 32))
        XCTAssertFalse(find("speechResult").exists)
        tap("endCheck")
        XCTAssertEqual(find("draft").value as? String, privateDraft)
        XCTAssertFalse(find("call").exists)
        tap("settings")
        XCTAssertTrue(find("openNotebook").label.contains("0"))
        tap("closeRoom")
        tap("preview")
        XCTAssertTrue(find("keepEditing").waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["A shield over a name"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'Report:'")).firstMatch.exists)
        shot("Private reading stays covered")
        tap("keepEditing")
        XCTAssertEqual(find("draft").value as? String, privateDraft)
        XCTAssertFalse(find("call").exists)
        tap("formSigns")
        tap("signalMenu")
        tap("signShow my reading")
        tap("preview")
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'Report:'"))
            .firstMatch.waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'This reveals your actual instrument reading'"))
            .firstMatch.waitForExistence(timeout: 5))
        shot("Explicit disclosure preview")
        tap("keepEditing")
        tap("formTalk")
        XCTAssertEqual(find("draft").value as? String, privateDraft)
        tap("preview")
        XCTAssertTrue(app.staticTexts["A shield over a name"].waitForExistence(timeout: 5))
        tap("keepEditing")
        XCTAssertFalse(find("call").exists)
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

    func testEnquiryAndSavedTrade() {
        depart(fleet: true)
        tap("replaySign6")
        tap("market")
        // A container identifier on DisclosureGroup overwrites the controls inside it.
        tap("Show a sample without trading")
        tap("sample")
        tap("Show sample")
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'raise a barrier'"))
            .firstMatch.waitForExistence(timeout: 6))
        tap("reviewTrade")
        tap("propose")
        tap("confirmTrade")
        tap("Customs")
        tap("askAccount")
        tap("reportAccount")
        tap("Send to council")
        XCTAssertTrue(find("accountReceipt").waitForExistence(timeout: 5))
        shot("Enquiry")
        app.terminate()
        app.launchArguments = ["-UITest"]
        app.launch()
        XCTAssertTrue(find("observation").waitForExistence(timeout: 8))
        tap("market")
        XCTAssertFalse(find("confirmTrade").exists)
        XCTAssertTrue(app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH '4 unreserved'"))
            .firstMatch.waitForExistence(timeout: 5))
        tap("Customs")
        XCTAssertTrue(find("accountReceipt").waitForExistence(timeout: 5))
        tap("closeRoom")
        seal("Drive")
        tap("reveal")
        tap("farewell")
        tap("Lumens")
        tap("Choose all available")
        let inspection = visible("farewellInspection")
        XCTAssertTrue(inspection.label.contains("Envoy if you keep it, Traveller if they accept"))
        shot("Farewell tradeoff")
        tap("reviewGift")
        tap("Cancel")
        tap("closeRoom")
        XCTAssertTrue(find("farewell").exists)
        tap("port")
        tap("council")
        tap("motionReserve the next survey")
        tap("rule")
        let finding = visible("enquiryFinding")
        XCTAssertTrue(finding.label.contains("Intent remains unknown"))
        shot("Council finding")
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
        rotate(.landscapeLeft)
        _ = visible("stamp0")
        shot("Drawing restored landscape")
        rotate(.portrait)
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
