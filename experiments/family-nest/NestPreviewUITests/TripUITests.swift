import CoreImage
import CoreLocation
import UIKit
import XCTest

// Run only in a disposable simulator. The sample uses the real Keychain,
// file protection and presentation code, with an isolated in-memory server.
@MainActor
final class TripUITests: XCTestCase {
    private let app = XCUIApplication()
    private let sample = UUID().uuidString
    private var tablet: Bool { UIDevice.current.userInterfaceIdiom == .pad }
    private var keepTitle: String { tablet ? "Keep on this iPad" : "Keep on this iPhone" }

    private func launch(_ options: [String] = [], offline: Bool = false) {
        continueAfterFailure = false
        app.launchArguments = ["-sample-trip"] + (offline ? ["-sample-offline"] : []) + options
        app.launchEnvironment = ["NEST_SAMPLE_ID": sample]
        app.launch()
        XCTAssertTrue(app.buttons["sample-connection"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["add-plan"].wait(for: \.isHittable, toEqual: true, timeout: 10))
    }

    private func tap(_ element: XCUIElement, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertTrue(element.waitForExistence(timeout: 5), "Missing \(element)", file: file, line: line)
        element.tap()
    }

    private func tab(_ name: String) {
        // iPadOS places the tabs in the top toolbar in a wide window.
        tap(tablet ? app.buttons[name].firstMatch : app.tabBars.buttons[name])
    }

    private func flip(_ toggle: XCUIElement) {
        reveal(toggle)
        // SwiftUI exposes both the label and the switch as one element.
        // Tap the thumb, so a multiline label can never swallow the tap.
        toggle.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 0.5))
            .withOffset(CGVector(dx: -26, dy: 0)).tap()
    }

    // A partially visible cell can report hittable while its center lies
    // below the floating tab bar. Bring the target fully into the viewport.
    private func reveal(_ element: XCUIElement) {
        let tabs = app.tabBars.firstMatch
        let bottom = tabs.exists && tabs.frame.midY > app.frame.midY ? tabs.frame.minY : app.frame.maxY - 14
        for _ in 0..<3 {
            if element.exists, element.isHittable, element.frame.midY < bottom { return }
            if element.exists && element.frame.midY < app.frame.midY {
                app.swipeDown()
            } else { app.swipeUp() }
        }
    }

    private func allowPhotos() {
        let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        if system.alerts.firstMatch.waitForExistence(timeout: 2) {
            tap(system.alerts.firstMatch.buttons["kTCCServicePhotosAdd-allow-button"].firstMatch)
        }
    }

    private func capture(_ label: String) {
        let image = XCTAttachment(screenshot: tablet ? XCUIScreen.main.screenshot() : app.screenshot())
        image.name = label
        image.lifetime = .keepAlways
        add(image)
    }

    private func displayedCodes(_ screen: XCUIScreenshot) -> [String] {
        let detector = CIDetector(ofType: CIDetectorTypeQRCode, context: nil,
                                  options: [CIDetectorAccuracy: CIDetectorAccuracyHigh])!
        let codes = detector.features(in: CIImage(cgImage: screen.image.cgImage!)) as! [CIQRCodeFeature]
        return codes.compactMap(\.messageString)
    }

    func testOfflineRelaunchAndReconnect() {
        launch()
        capture("Trip")
        tap(app.buttons["sample-connection"])
        tap(app.buttons["add-plan"])
        tap(app.textFields["plan-title"])
        app.textFields["plan-title"].typeText("Sunset walk")
        capture("Edit itinerary")
        tap(app.buttons["save-plan"])
        tab("Chat")
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        tap(draft)
        draft.typeText("Meet by the pier")
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Meet by the pier"].waitForExistence(timeout: 5))
        capture("Chat offline")
        app.terminate()
        launch(offline: true)
        XCTAssertTrue(app.staticTexts["Offline"].waitForExistence(timeout: 5))
        app.swipeUp()
        tap(app.buttons["edit-plan--1"])
        XCTAssertTrue(app.textFields["plan-title"].isEnabled)
        XCTAssertEqual(app.textFields["plan-title"].value as? String, "Sunset walk")
        tap(app.textFields["plan-title"])
        app.textFields["plan-title"].typeText(" together")
        tap(app.buttons["Cancel"])
        tap(app.buttons["Keep editing"])
        XCTAssertEqual(app.textFields["plan-title"].value as? String, "Sunset walk together")
        tap(app.buttons["Cancel"])
        tap(app.buttons["Discard edits"])
        tab("Chat")
        XCTAssertTrue(app.staticTexts["Meet by the pier"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Waiting to send"].exists)
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.staticTexts["Waiting to send"].waitForNonExistence(timeout: 8))
        XCTAssertTrue(app.staticTexts["Meet by the pier"].exists)
        XCTAssertTrue(app.staticTexts["Sent"].waitForExistence(timeout: 5))
        capture("Chat delivered")
        tab("Trip")
        app.swipeUp()
        XCTAssertTrue(app.staticTexts["Sunset walk"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["Saved here · Waiting to sync"].exists)
        capture("Saved itinerary")
    }

    func testPassesAndAccount() {
        launch()
        tap(app.buttons["qr-passes"])
        for number in 1...5 {
            XCTAssertTrue(app.staticTexts["Pass \(number) of 5"].waitForExistence(timeout: 3))
            let screenshot = app.screenshot()
            let image = XCTAttachment(screenshot: screenshot)
            image.name = "Pass \(number)"
            image.lifetime = .keepAlways
            add(image)
            XCTAssertEqual(displayedCodes(screenshot), ["NEST-SAMPLE-\(number)"])
            if number < 5 { tap(app.buttons["Next pass"]) }
        }
        XCTAssertFalse(app.buttons["Next pass"].isEnabled)
        tap(app.navigationBars.buttons.firstMatch)
        tap(app.buttons["my-account"])
        tap(app.buttons["Sign out"])
        tap(app.buttons["Cancel"])
        tap(app.buttons["Sign out"])
        tap(app.buttons["Sign out and clear"])
        XCTAssertTrue(app.buttons["Sign in with Google"].waitForExistence(timeout: 4))
        capture("Welcome")
    }

    func testOfflineTravelDocuments() {
        launch()
        tap(app.buttons["sample-connection"])
        tap(app.buttons["trip-pdfs"])
        XCTAssertTrue(app.staticTexts["EXAMPLE"].waitForExistence(timeout: 5))
        capture("Travel documents")
        for label in ["Save itinerary PDF", "Save QR passes PDF"] {
            let button = app.buttons[label]
            if !button.isHittable { app.swipeUp() }
            tap(button)
            // The picker owns the destination. Cancel without writing to
            // a Files provider the operator might have configured.
            tap(app.buttons["Cancel"].firstMatch)
            XCTAssertTrue(app.buttons[label].waitForExistence(timeout: 5))
        }
    }

    func testUpNextOpensDepartureDay() {
        launch(["-sample-flight-next"])
        tap(app.buttons["sample-connection"])
        tap(app.buttons["up-next"])
        let departure = app.staticTexts["Homeward · Departure"]
        XCTAssertTrue(departure.wait(for: \.isHittable, toEqual: true, timeout: 5))
        XCTAssertFalse(app.staticTexts["Garden shuttle"].exists)
        XCTAssertFalse(app.staticTexts["Homeward · Arrival"].exists)
        capture("Upcoming flight")
    }

    func testAdaptiveTripAndPasses() {
        XCUIDevice.shared.orientation = .portrait
        defer { XCUIDevice.shared.orientation = .portrait }
        launch(["-sample-flight-next"])
        let passes = app.buttons["qr-passes"]
        let plan = app.buttons["edit-plan-1"]
        XCTAssertTrue(passes.label.contains(tablet ? "iPad" : "iPhone"))
        if tablet {
            XCTAssertTrue(app.collectionViews["trip-overview"].exists)
            XCTAssertTrue(plan.isHittable)
            XCTAssertLessThan(passes.frame.maxX, plan.frame.minX)
            capture("iPad portrait")
            XCUIDevice.shared.orientation = .landscapeLeft
            XCTAssertTrue(plan.wait(for: \.isHittable, toEqual: true, timeout: 5))
            XCTAssertGreaterThan(app.frame.width, app.frame.height)
            capture("iPad landscape")
        } else {
            XCTAssertFalse(app.collectionViews["trip-overview"].exists)
        }
        tap(passes)
        tap(app.buttons["Next pass"])
        if tablet { XCUIDevice.shared.orientation = .portrait }
        XCTAssertTrue(app.staticTexts["Pass 2 of 5"].waitForExistence(timeout: 5))
        XCTAssertEqual(displayedCodes(app.screenshot()), ["NEST-SAMPLE-2"])
        tap(app.navigationBars.buttons.firstMatch)
        if tablet {
            tab("Album")
            tap(app.buttons["Photo from River"])
            XCTAssertTrue(app.buttons[keepTitle].waitForExistence(timeout: 5))
            XCUIDevice.shared.orientation = .landscapeRight
            XCTAssertTrue(app.images["Family photo"].isHittable)
            XCTAssertLessThan(app.images["Family photo"].frame.maxX, app.buttons[keepTitle].frame.minX)
            capture("iPad photo review")
        }
    }

    func testCompactTripWindow() {
        XCUIDevice.shared.orientation = .portrait
        launch()
        let overview = app.collectionViews["trip-overview"]
        let itinerary = app.collectionViews["trip-itinerary"]
        let window = app.windows.firstMatch
        // The iPadOS 26+ simulator defaults to resizable windows. Drag the
        // actual resize handle to exercise safe areas, tabs and rotation.
        let full = XCUIScreen.main.screenshot().image.size
        func resize(_ width: CGFloat, _ height: CGFloat) {
            let start = window.coordinate(withNormalizedOffset: CGVector(dx: 1, dy: 1))
                .withOffset(CGVector(dx: -8, dy: -8))
            let end = window.coordinate(withNormalizedOffset: .zero)
                .withOffset(CGVector(dx: width - 8, dy: height - 8))
            start.press(forDuration: 0.2, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.4)
        }
        func maximize() {
            guard !overview.exists else { return }
            // Double-tap the window header to fill the display again.
            window.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0))
                .withOffset(CGVector(dx: 0, dy: 8)).doubleTap()
            if !overview.waitForExistence(timeout: 3) {
                let tree = XCTAttachment(string: "\(full) \(window.frame) \(app.frame)\n\(XCUIApplication(bundleIdentifier: "com.apple.springboard").debugDescription)")
                tree.name = "Window controls"
                tree.lifetime = .keepAlways
                add(tree)
            }
            XCTAssertTrue(overview.exists)
        }
        if tablet {
            guard #available(iOS 26.0, *) else { return }
            maximize()
            resize(405, 830)
        }
        XCTAssertTrue(overview.waitForNonExistence(timeout: 5))
        XCTAssertLessThan(itinerary.frame.width, 600)
        let passes = app.buttons["qr-passes"]
        XCTAssertTrue(passes.isHittable)
        XCTAssertTrue(passes.label.contains(tablet ? "iPad" : "iPhone"))
        capture(tablet ? "iPad compact window" : "Compact trip")
        tap(passes)
        tap(app.buttons["Next pass"])
        XCTAssertTrue(app.staticTexts["Pass 2 of 5"].waitForExistence(timeout: 5))
        // app.screenshot() crops from the physical display origin even
        // when a compact window is centered elsewhere on the display.
        XCTAssertEqual(displayedCodes(XCUIScreen.main.screenshot()), ["NEST-SAMPLE-2"])
        tap(app.navigationBars.buttons.firstMatch)
        tab("Chat")
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        tap(draft)
        draft.typeText("Heading back")
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Sent"].waitForExistence(timeout: 6))
        tap(app.buttons["Hide keyboard"])
        tab("Album")
        reveal(app.buttons["Photo from River"])
        tap(app.buttons["Photo from River"])
        reveal(app.buttons[keepTitle])
        tap(app.buttons[keepTitle])
        XCTAssertTrue(app.buttons["local-media-saved"].waitForExistence(timeout: 6))
        if tablet {
            tab("Trip")
            maximize()
        }
    }

    func testAdminCanCancelQueuedDeletion() {
        launch()
        tap(app.buttons["sample-connection"])
        app.swipeUp()
        tap(app.buttons["edit-plan-2"])
        app.swipeUp()
        tap(app.buttons["Delete from trip"])
        tap(app.buttons["Delete for everyone"])
        let waiting = app.staticTexts["Waiting to delete"]
        XCTAssertTrue(waiting.waitForExistence(timeout: 5))
        tap(app.buttons["edit-plan-2"])
        XCTAssertFalse(app.buttons["save-plan"].exists)
        app.swipeUp()
        tap(app.buttons["Cancel deletion"])
        tap(app.buttons["Keep in trip"])
        XCTAssertTrue(waiting.waitForNonExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Dinner by the water"].exists)
    }

    func testPhotosExport() {
        launch()
        tab("Album")
        tap(app.buttons["Photo from River"])
        let save = app.buttons["Save to Photos"]
        if !save.isHittable { app.swipeUp() }
        tap(save)
        allowPhotos()
        XCTAssertTrue(app.staticTexts["Saved to Photos."].waitForExistence(timeout: 8))
        capture("Photos export")
        app.swipeDown()
        tap(app.buttons["Back to album"])
        tap(app.buttons["Choose photo or video"])
        let photo = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Photo,'")).firstMatch
        tap(photo)
        let keep = app.buttons[keepTitle]
        XCTAssertTrue(keep.waitForExistence(timeout: 8))
        reveal(keep)
        tap(keep)
        XCTAssertTrue(app.buttons["local-media-saved"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Photo from Sam"].exists)
    }

    private func openCamera(allow: Bool) {
        app.resetAuthorizationStatus(for: .location)
        launch(["-sample-camera"])
        tab("Album")
        let toggle = app.switches["camera-location"].firstMatch
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        if toggle.value as? String == "0" { flip(toggle) }
        XCTAssertEqual(toggle.value as? String, "1")
        tap(app.buttons["Photo"].firstMatch)
        let alert = XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 8))
        let prefix = allow ? "Allow While" : "Don"
        tap(alert.buttons.matching(NSPredicate(format: "label BEGINSWITH[c] %@", prefix)).firstMatch)
    }

    func testCameraLocationPrivateByDefault() {
        defer { XCUIDevice.shared.location = nil }
        openCamera(allow: true)
        XCUIDevice.shared.location = XCUILocation(location: CLLocation(latitude: 21.975, longitude: -159.425))
        XCTAssertTrue(app.staticTexts["Location ready"].waitForExistence(timeout: 8))
        tap(app.buttons["Take sample photo"])
        let toggle = app.switches["share-photo-location"].firstMatch
        reveal(toggle)
        XCTAssertTrue(toggle.waitForExistence(timeout: 5))
        XCTAssertEqual(toggle.value as? String, "0")
        let whereTaken = app.staticTexts.matching(NSPredicate(format: "label CONTAINS '21.97500' AND label CONTAINS '159.42500'")).firstMatch
        XCTAssertTrue(whereTaken.exists)
        capture("Private photo location")
        let share = app.buttons["Share with family"]
        reveal(share)
        tap(share)
        let sent = app.buttons["Photo from Sam"]
        XCTAssertTrue(app.buttons["local-media-shared"].waitForExistence(timeout: 8))
        reveal(sent)
        tap(sent)
        XCTAssertTrue(app.buttons["Save to Photos"].waitForExistence(timeout: 5))
        XCTAssertFalse(whereTaken.exists)
        tap(app.buttons["Back to album"])
        tap(app.buttons["local-media-shared"])
        XCTAssertTrue(whereTaken.waitForExistence(timeout: 5))
        XCTAssertFalse(toggle.exists)
        let export = app.buttons["Save to Photos"]
        reveal(export)
        tap(export)
        allowPhotos()
        XCTAssertTrue(app.staticTexts["Saved to Photos."].waitForExistence(timeout: 8))
    }

    func testCameraDenialAndUnsupportedRAW() {
        openCamera(allow: false)
        XCTAssertTrue(app.staticTexts["Location access off"].waitForExistence(timeout: 6))
        tap(app.buttons["Take sample photo"])
        let share = app.buttons["Share with family"]
        reveal(share)
        XCTAssertTrue(share.isEnabled)
        XCTAssertFalse(app.switches["share-photo-location"].firstMatch.exists)
        XCTAssertTrue(app.staticTexts["No location available for this photo."].exists)
        app.swipeDown()
        tap(app.buttons["Back to album"])
        tap(app.alerts.buttons["Discard"])
        tap(app.buttons["RAW"])
        XCTAssertTrue(app.staticTexts["RAW unavailable"].waitForExistence(timeout: 8))
        tap(app.buttons["Back to album"])
        flip(app.switches["camera-location"].firstMatch)
        XCTAssertEqual(app.switches["camera-location"].firstMatch.value as? String, "0")
        tap(app.buttons["Photo"].firstMatch)
        XCTAssertTrue(app.staticTexts["Photo location off."].waitForExistence(timeout: 5))
        tap(app.buttons["Cancel"])
        flip(app.switches["camera-location"].firstMatch)
    }

    func testRAWOriginalAndTaggedShare() {
        launch(["-sample-raw"])
        tap(app.buttons["sample-connection"])
        tab("Album")
        tap(app.buttons["Review sample RAW"])
        let jpeg = app.buttons["Save JPEG to Photos"]
        let dng = app.buttons["Save DNG to Files"]
        let raw = app.buttons["Save RAW to Photos"]
        let toggle = app.switches["share-photo-location"].firstMatch
        XCTAssertTrue(app.images["Family photo"].waitForExistence(timeout: 8))
        reveal(toggle)
        XCTAssertEqual(toggle.value as? String, "0")
        capture("RAW review")
        reveal(jpeg)
        tap(jpeg)
        allowPhotos()
        XCTAssertTrue(app.staticTexts["Saved to Photos."].waitForExistence(timeout: 8))
        reveal(dng)
        tap(dng)
        tap(app.buttons["Cancel"].firstMatch)
        // Saving the companion and cancelling the DNG picker must still
        // protect the only RAW copy against accidental dismissal.
        app.swipeDown()
        tap(app.buttons["Back to album"])
        tap(app.alerts.buttons["Keep reviewing"])
        let keep = app.buttons[keepTitle]
        reveal(keep)
        tap(keep)
        XCTAssertTrue(app.buttons["local-media-saved"].waitForExistence(timeout: 6))
        app.terminate()
        launch(offline: true)
        tab("Album")
        tap(app.buttons["local-media-saved"])
        reveal(raw)
        tap(raw)
        XCTAssertTrue(app.staticTexts["RAW saved to Photos."].waitForExistence(timeout: 10))
        capture("RAW export")
        reveal(toggle)
        XCTAssertEqual(toggle.value as? String, "0")
        flip(toggle)
        XCTAssertEqual(toggle.value as? String, "1")
        reveal(app.buttons["Share with family"])
        tap(app.buttons["Share with family"])
        tap(app.buttons["Pause"])
        app.terminate()
        launch(offline: true)
        tab("Album")
        tap(app.buttons["Resume"])
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.buttons["local-media-shared"].waitForExistence(timeout: 8))
        let family = app.buttons["Photo from Sam"]
        reveal(family)
        tap(family)
        let included = app.staticTexts["The family copy includes this location. Saved copies keep it."]
        XCTAssertTrue(included.waitForExistence(timeout: 6))
        XCTAssertFalse(toggle.exists || raw.exists || dng.exists)
        capture("Shared photo location")
        tap(app.buttons["Back to album"])
        tap(app.buttons["local-media-shared"])
        reveal(raw)
        XCTAssertTrue(raw.exists && dng.exists && !toggle.exists)
    }

    func testOfflineCaptureKeepsItsOnlyCopyAfterSharing() {
        // Inject a fictional camera result on a simulator without a lens.
        // The normal review, storage, restart and upload paths follow.
        launch(["-sample-capture"])
        tap(app.buttons["sample-connection"])
        tab("Album")
        tap(app.buttons["Review sample capture"])
        tap(app.buttons["Back to album"])
        tap(app.alerts.buttons["Keep reviewing"])
        tab("Trip")
        tab("Album")
        let share = app.buttons["Share with family"]
        reveal(share)
        tap(share)
        XCTAssertTrue(app.buttons["local-media-queued"].waitForExistence(timeout: 5))
        app.terminate()
        launch(offline: true)
        tab("Album")
        XCTAssertTrue(app.buttons["local-media-queued"].waitForExistence(timeout: 5))
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.buttons["local-media-shared"].waitForExistence(timeout: 8))
        XCTAssertTrue(app.buttons["Photo from Sam"].waitForExistence(timeout: 5))
        tap(app.buttons["sample-connection"])
        tap(app.buttons["local-media-shared"])
        XCTAssertTrue(app.images["Family photo"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Save to Photos"].exists)
    }

    func testRejectedLoginAndExplicitSignOut() {
        launch()
        tap(app.buttons["sample-connection"])
        tab("Chat")
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        tap(draft)
        draft.typeText("Private pending note")
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Waiting to send"].waitForExistence(timeout: 5))
        app.terminate()
        app.launchArguments = ["-sample-trip", "-sample-rejected"]
        app.launch()
        XCTAssertTrue(app.staticTexts["Your session ended. Sign in with the same account to resume saved changes."].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["Sign in with Google"].exists)
        XCTAssertFalse(app.buttons["Chat"].firstMatch.exists)
        XCTAssertFalse(app.staticTexts["Private pending note"].exists)
        app.terminate()
        // Simulate the same verified member returning. Only the encrypted
        // journal survives the rejection; the in-memory room starts empty.
        launch()
        tab("Chat")
        XCTAssertTrue(app.staticTexts["Private pending note"].waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["Waiting to send"].waitForNonExistence(timeout: 6))
        tap(app.buttons["sample-connection"])
        tap(draft)
        draft.typeText("Discard this message")
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Waiting to send"].waitForExistence(timeout: 5))
        tap(app.buttons["my-account"])
        tap(app.buttons["Sign out"])
        tap(app.buttons["Sign out and clear"])
        XCTAssertTrue(app.buttons["Sign in with Google"].waitForExistence(timeout: 5))
        app.terminate()
        launch()
        tab("Chat")
        XCTAssertTrue(app.staticTexts["I’ll meet you at the fountain."].waitForExistence(timeout: 5))
        XCTAssertFalse(app.staticTexts["Discard this message"].exists)
    }

    func testCalendarOffline() {
        launch()
        tab("Calendar")
        let picnic = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Sample picnic'")).firstMatch
        XCTAssertTrue(picnic.waitForExistence(timeout: 6))
        app.terminate()
        launch(offline: true)
        tab("Calendar")
        XCTAssertTrue(picnic.waitForExistence(timeout: 6))
        capture("Offline calendar")
        tab("Family")
        XCTAssertTrue(app.staticTexts["Updates unavailable. Pull down to retry."].waitForExistence(timeout: 6))
        XCTAssertFalse(app.buttons["Share my location for 1 hour"].isEnabled)
    }

    func testCompetingEdit() {
        launch(["-sample-conflict"])
        app.swipeUp()
        tap(app.buttons["edit-plan-1"])
        let title = app.textFields["plan-title"]
        tap(title)
        title.typeText(" for two")
        tap(app.buttons["save-plan"])
        let review = app.buttons["edit-plan-1"]
        XCTAssertTrue(app.staticTexts["Needs review"].firstMatch.waitForExistence(timeout: 8))
        tap(review)
        XCTAssertTrue(app.staticTexts["Family changed the pickup"].waitForExistence(timeout: 5))
        capture("Resolve conflicting plans")
        tap(app.buttons["save-plan"])
        XCTAssertTrue(app.staticTexts["Garden shuttle for two"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.staticTexts["Needs review"].firstMatch.waitForNonExistence(timeout: 5))
    }

    func testReservationPassWarning() {
        launch()
        app.swipeUp()
        tap(app.buttons["edit-plan-1"])
        let code = app.textFields["booking-confirmation"]
        tap(code)
        code.typeText("2")
        tap(app.buttons["save-plan"])
        tap(app.alerts.buttons["Cancel"])
        XCTAssertTrue(code.exists)
        tap(app.buttons["save-plan"])
        tap(app.alerts.buttons["Save and detach"])
        tap(app.alerts.buttons["OK"])
        app.swipeDown()
        XCTAssertTrue(app.staticTexts["No QR passes attached"].waitForExistence(timeout: 5))
        app.terminate()
        launch(offline: true)
        XCTAssertFalse(app.buttons["qr-passes"].exists)
        XCTAssertTrue(app.staticTexts["No QR passes attached"].waitForExistence(timeout: 5))
        tap(app.buttons["trip-pdfs"])
        XCTAssertTrue(app.buttons["Save itinerary PDF"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Save QR passes PDF"].exists)
    }

    func testReplacementPassesSavedOnReconnect() {
        launch(["-sample-pass-update"])
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.staticTexts["Offline"].waitForExistence(timeout: 5))
        tap(app.buttons["qr-passes"])
        tap(app.buttons["Next pass"])
        XCTAssertTrue(app.staticTexts["Pass 2 of 5"].waitForExistence(timeout: 5))
        XCTAssertEqual(displayedCodes(app.screenshot()), ["NEST-SAMPLE-2"])
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.alerts.staticTexts["QR passes updated"].waitForExistence(timeout: 8))
        tap(app.alerts.buttons["OK"])
        XCTAssertTrue(app.staticTexts["Pass 1 of 5"].waitForExistence(timeout: 5))
        XCTAssertEqual(displayedCodes(app.screenshot()), ["UPDATED-1"])
        app.terminate()
        launch(offline: true)
        tap(app.buttons["qr-passes"])
        XCTAssertTrue(app.staticTexts["Pass 1 of 5"].waitForExistence(timeout: 5))
        XCTAssertEqual(displayedCodes(app.screenshot()), ["UPDATED-1"])
    }

    func testInterruptedPassUpdateKeepsLabeledCopy() {
        launch(["-sample-pass-interrupted"])
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.staticTexts["Offline"].waitForExistence(timeout: 5))
        tap(app.buttons["sample-connection"])
        let warning = app.descendants(matching: .any)["older-travel-copy"].firstMatch
        XCTAssertTrue(warning.waitForExistence(timeout: 6))
        app.terminate()
        launch(["-sample-pass-update"], offline: true)
        XCTAssertTrue(warning.waitForExistence(timeout: 6))
        tap(app.buttons["trip-pdfs"])
        XCTAssertTrue(app.staticTexts["EXAMPLE"].waitForExistence(timeout: 5))
        XCTAssertTrue(warning.exists)
        tap(app.navigationBars.buttons.firstMatch)
        tap(app.buttons["qr-passes"])
        XCTAssertTrue(app.staticTexts["Pass 1 of 5"].waitForExistence(timeout: 5))
        XCTAssertTrue(warning.exists)
        XCTAssertEqual(displayedCodes(app.screenshot()), ["NEST-SAMPLE-1"])
        capture("Older pass copy")
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.alerts.staticTexts["QR passes updated"].waitForExistence(timeout: 8))
        tap(app.alerts.buttons["OK"])
        XCTAssertTrue(warning.waitForNonExistence(timeout: 5))
        XCTAssertEqual(displayedCodes(app.screenshot()), ["UPDATED-1"])
    }

    func testRecoverReplyToRemovedMessage() {
        launch(["-sample-remove-parent"])
        tap(app.buttons["sample-connection"])
        tab("Chat")
        let river = app.staticTexts["I’ll meet you at the fountain."]
        XCTAssertTrue(river.waitForExistence(timeout: 6))
        river.press(forDuration: 1)
        tap(app.buttons["Reply"])
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        tap(draft)
        draft.typeText("Meet by the gate")
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Waiting to send"].waitForExistence(timeout: 5))
        tap(app.buttons["sample-connection"])
        let recover = app.buttons["Move back to draft"]
        XCTAssertTrue(recover.waitForExistence(timeout: 8))
        capture("Review reply")
        tap(recover)
        XCTAssertEqual(draft.value as? String, "Meet by the gate")
        XCTAssertFalse(app.buttons["Cancel reply"].exists)
        XCTAssertFalse(recover.exists)
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Sent"].waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["Meet by the gate"].exists)
        XCTAssertEqual(app.staticTexts.matching(identifier: "Meet by the gate").count, 1)
    }

    func testReplyReactAndRemove() {
        launch()
        tab("Chat")
        let river = app.staticTexts["I’ll meet you at the fountain."]
        XCTAssertTrue(river.waitForExistence(timeout: 5))
        river.press(forDuration: 1)
        tap(app.buttons["Reply"])
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        tap(draft)
        draft.typeText("See you shortly")
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["River: I’ll meet you at the fountain."].waitForExistence(timeout: 6))
        let message = app.staticTexts["See you shortly"]
        message.press(forDuration: 1)
        tap(app.buttons["👍"])
        XCTAssertTrue(app.buttons["👍 sam"].waitForExistence(timeout: 5))
        capture("Chat reply")
        message.press(forDuration: 1)
        tap(app.buttons["Remove"])
        tap(app.buttons["Remove for everyone"])
        XCTAssertTrue(app.staticTexts["Message removed"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["👍 sam"].exists)
        XCTAssertFalse(message.exists)
    }

    func testPrivateDraftSurvivesOfflineRelaunch() {
        launch()
        tap(app.buttons["sample-connection"])
        tab("Chat")
        let river = app.staticTexts["I’ll meet you at the fountain."]
        XCTAssertTrue(river.waitForExistence(timeout: 6))
        river.press(forDuration: 1)
        tap(app.buttons["Reply"])
        let draft = app.descendants(matching: .any)["chat-draft"].firstMatch
        tap(draft)
        draft.typeText("Draft at the gate")
        tap(app.buttons["my-account"])
        XCTAssertTrue(app.staticTexts["Private chat draft"].waitForExistence(timeout: 5))
        app.terminate()
        launch(offline: true)
        tab("Chat")
        XCTAssertTrue(draft.waitForExistence(timeout: 5))
        XCTAssertEqual(draft.value as? String, "Draft at the gate")
        XCTAssertTrue(app.buttons["Cancel reply"].exists)
        tap(app.buttons["sample-connection"])
        XCTAssertFalse(app.staticTexts["Waiting to send"].exists)
        XCTAssertFalse(app.staticTexts["Sent"].exists)
        tap(app.buttons["send-message"])
        XCTAssertTrue(app.staticTexts["Sent"].waitForExistence(timeout: 6))
        XCTAssertTrue(app.staticTexts["River: I’ll meet you at the fountain."].exists)
        app.terminate()
        launch(offline: true)
        tab("Chat")
        XCTAssertTrue(app.staticTexts["Draft at the gate"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Cancel reply"].exists)
        XCTAssertFalse(app.buttons["send-message"].isEnabled)
    }

    func testLocalAlbumCopyAndSharing() {
        launch()
        tab("Album")
        tap(app.buttons["Photo from River"])
        capture("Photo")
        tap(app.buttons[keepTitle])
        tap(app.buttons["sample-connection"])
        tap(app.buttons["local-media-saved"])
        tap(app.buttons["Share with family"])
        tap(app.buttons["Pause"])
        app.terminate()
        launch(offline: true)
        tab("Album")
        capture("Album after restart")
        reveal(app.buttons["Photo from River"])
        tap(app.buttons["Photo from River"])
        XCTAssertTrue(app.staticTexts["Saved preview. Connect to open the full file."].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["Save to Photos"].exists)
        tap(app.buttons["Back to album"])
        tap(app.buttons["Resume"])
        XCTAssertTrue(app.buttons["local-media-queued"].waitForExistence(timeout: 5))
        tap(app.buttons["sample-connection"])
        XCTAssertTrue(app.buttons["Photo from Sam"].waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["local-media-queued"].exists)
        XCTAssertTrue(app.buttons["local-media-shared"].exists)
        reveal(app.buttons["Photo from Sam"])
        capture("Family album")
        tap(app.buttons["Photo from Sam"])
        reveal(app.buttons["Remove from album"])
        tap(app.buttons["Remove from album"])
        tap(app.buttons["Remove for everyone"])
        XCTAssertTrue(app.buttons["Photo from Sam"].waitForNonExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Photo from River"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["local-media-removed"].exists)
    }
}
