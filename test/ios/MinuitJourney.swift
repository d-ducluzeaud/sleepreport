import XCTest

// Run only on a dedicated simulator with SleepReport's synthetic Minuit scenario.
@MainActor
final class MinuitJourney: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.dducluzeaud.sleepreport")

    private func find(_ label: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", label)).firstMatch
    }

    private func expect(_ label: String, file: StaticString = #filePath, line: UInt = #line) {
        let item = find(label)
        XCTAssertTrue(item.exists || item.waitForExistence(timeout: 5), label, file: file, line: line)
    }

    private func capture(_ name: String) {
        let image = XCTAttachment(screenshot: app.screenshot())
        image.name = name
        image.lifetime = .keepAlways
        add(image)
    }

    private func reveal(_ button: XCUIElement) {
        for _ in 0..<6 {
            if button.isHittable { return }
            app.swipeUp()
        }
        XCTAssertTrue(button.isHittable)
    }

    private let observation = "7 heures 52 minutes d’observation, dont 24 minutes d’éveil"
    private let firstWake = "Période 5 sur 23, Éveil, 01:01 – 01:06, 5 minutes sur 24 minutes cette nuit"
    private let wakeRow = "Période 5 sur 23, 01:01 – 01:06, Éveil, 5 minutes"

    private func returnToSummary() {
        let back = app.buttons["Retour au résumé"]
        XCTAssertTrue(back.isHittable, "Returning must not require scrolling")
        back.tap()
        expect("SleepReport")
        expect(observation)
    }

    private func selectWakeAndReturn(captureName: String) {
        let row = app.buttons[wakeRow]
        reveal(row)
        row.tap()
        expect(firstWake)
        XCTAssertTrue(row.isSelected)
        expectWakeInViewport()
        capture(captureName)
        returnToSummary()
    }

    private func expectWakeInViewport() {
        let card = find(firstWake)
        XCTAssertTrue(app.frame.contains(card.frame), "Wake card outside viewport: \(card.frame)")
        XCTAssertGreaterThanOrEqual(card.frame.minY, app.buttons["Retour au résumé"].frame.maxY)
    }

    private func tapPeriod(midpoint: CGFloat, lane: Int, offset: CGFloat = 0) {
        let plot = app.descendants(matching: .any)["timeline-plot"]
        reveal(plot)
        // The synthetic night spans 472 minutes and four phase lanes, starting with wake.
        let point = plot.coordinate(withNormalizedOffset: CGVector(
            dx: midpoint / 472, dy: (CGFloat(lane) + 0.5) / 4
        ))
        point.withOffset(CGVector(dx: offset, dy: 0)).tap()
    }

    func testReport() {
        continueAfterFailure = false
        app.launch()
        expect("7 heures 28 minutes de sommeil enregistré")
        expect("Données simulées")
        expect("Nuit du 12 au 13 décembre")
        expect("SleepReport")
        expect("Endormissement à 23:12")
        expect("Réveil à 07:04")
        expect(observation)
        capture("overview")
        let explore = app.buttons["Explorer ma nuit"]
        XCTAssertTrue(explore.isHittable, "Explore must be available without scrolling")
        XCTAssertTrue(app.frame.contains(explore.frame))
        let heading = find("Phases de la nuit").frame
        XCTAssertGreaterThanOrEqual(explore.frame.minX, heading.maxX)
        XCTAssertTrue((explore.frame.minY...explore.frame.maxY).contains(heading.midY))
        XCTAssertGreaterThanOrEqual(explore.frame.width, 44)
        XCTAssertGreaterThanOrEqual(explore.frame.height, 44)
        for label in ["Sommeil léger, 4 heures 7 minutes", "Sommeil profond, 1 heure 46 minutes",
                      "Sommeil paradoxal, 1 heure 35 minutes", "Éveil, 24 minutes"] {
            expect(label)
        }
        explore.tap()
        expect("Données simulées")
        expect("7 heures 28 minutes de sommeil enregistré")
        expect("Temps d’éveil, 24 minutes")
        expect("Période 2 sur 23, Sommeil profond, 23:36 – 00:17, 41 minutes sur 1 heure 46 minutes cette nuit")
        XCTAssertFalse(find("Période 2 sur 23").exists)
        capture("detail")

        let previous = app.buttons["Période précédente"]
        let next = app.buttons["Période suivante"]
        reveal(previous)
        previous.tap()
        expect("Période 1 sur 23, Sommeil léger, 23:12 – 23:36, 24 minutes sur 4 heures 7 minutes cette nuit")
        XCTAssertFalse(previous.isEnabled)
        for index in 2...23 {
            next.tap()
            // The card starts with the phase after the position. Buttons start with a time.
            let pattern = "Période \(index) sur 23, (Sommeil léger|Sommeil profond|Sommeil paradoxal|Éveil), .+"
            let card = app.descendants(matching: .any)
                .matching(NSPredicate(format: "label MATCHES %@", pattern)).firstMatch
            XCTAssertTrue(card.exists || card.waitForExistence(timeout: 5), pattern)
        }
        XCTAssertFalse(next.isEnabled)
        expect("Période 23 sur 23, Sommeil léger, 06:44 – 07:04, 20 minutes sur 4 heures 7 minutes cette nuit")
        selectWakeAndReturn(captureName: "selection")

        // 01:01–01:06 is only a few points wide. Start each tap from another selection.
        tapPeriod(midpoint: 111.5, lane: 0)
        expect(firstWake)
        expectWakeInViewport()
        capture("wake")
        for offset: CGFloat in [-4, 4] {
            tapPeriod(midpoint: 158, lane: 3)
            expect("Période 7 sur 23, Sommeil profond, 01:33 – 02:07, 34 minutes sur 1 heure 46 minutes cette nuit")
            tapPeriod(midpoint: 111.5, lane: 0, offset: offset)
            expect(firstWake)
        }
        returnToSummary()
        app.swipeUp()
        XCTAssertTrue(find("Éveil, 24 minutes").isHittable)
        capture("phases")
    }

    // December 13 is the initial selection. Returning to it would hide a reset.
    private func checkAlternateNight() {
        let day = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "mardi 8 décembre 2026,")).firstMatch
        if !day.isHittable { app.swipeDown() }
        reveal(day)
        XCTAssertFalse(day.isSelected)
        day.tap()
        let title = "Nuit du 7 au 8 décembre"
        expect(title)
        let open = app.buttons["Explorer ma nuit"]
        XCTAssertTrue(day.isSelected)
        XCTAssertTrue(open.isHittable, "Opening the selected night must not require scrolling")
        XCTAssertTrue(app.frame.contains(open.frame))
        open.tap()
        let back = app.buttons["Retour aux tendances"]
        reveal(back)
        expect(title)
        back.tap()
        expect("Explorer ma nuit")
        XCTAssertTrue(day.isSelected, "The selected night must survive the round trip")
        expect(title)
        XCTAssertTrue(open.isHittable, "Returning must not require scrolling")
        XCTAssertTrue(app.frame.contains(open.frame))
        capture("alternate-returned")
    }

    private func checkInsight(_ label: String, title: String, duration: String, captureName: String) {
        let shortcut = app.buttons[label]
        reveal(shortcut)
        capture(captureName)
        shortcut.tap()
        expect(title)
        let open = app.buttons["Explorer ma nuit"]
        XCTAssertTrue(open.isHittable, "The selected night must be reachable without scrolling")
        capture("\(captureName)-selected")
        open.tap()
        expect(title)
        expect(duration)
        let back = app.buttons["Retour aux tendances"]
        reveal(back)
        back.tap()
        expect("Repères du mois")
        expect(title)
        XCTAssertTrue(open.isHittable)
    }

    func testInsights() {
        continueAfterFailure = false
        app.launch()
        expect("SleepReport")
        let trends = app.buttons["Tendances"]
        reveal(trends)
        trends.tap()
        let month = app.buttons["1 mois"]
        XCTAssertTrue(month.waitForExistence(timeout: 8))
        reveal(month)
        month.tap()
        expect("Repères du mois")
        expect("15\u{00a0}min de plus le week-end")
        expect("8 nuits le week-end et 21 en semaine")
        reveal(find("Repères du mois"))
        capture("insights")
        checkInsight(
            "Sélectionner la nuit la plus courte, 31 décembre 2026, 6 heures 36 minutes",
            title: "Nuit du 30 au 31 décembre",
            duration: "6 heures 36 minutes de sommeil enregistré",
            captureName: "shortest"
        )
        checkInsight(
            "Sélectionner la nuit la plus longue, 27 décembre 2026, 8 heures 17 minutes",
            title: "Nuit du 26 au 27 décembre",
            duration: "8 heures 17 minutes de sommeil enregistré",
            captureName: "longest"
        )
    }

    func testTrends() {
        continueAfterFailure = false
        app.launch()
        expect("7 heures 28 minutes de sommeil enregistré")
        let trends = app.buttons["Tendances"]
        XCTAssertTrue(trends.isHittable)
        trends.tap()
        expect("29 nuits complètes sur 31")
        capture("calendar")

        app.buttons["1 mois"].tap()
        expect("7 h 30 de sommeil moyen par nuit")
        capture("month")
        app.buttons["6 mois"].tap()
        expect("7 h 29 de sommeil moyen par nuit")
        expect("172 nuits complètes sur 184")
        capture("semester")
        app.buttons["Calendrier"].tap()

        let day = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "dimanche 13 décembre 2026,")).firstMatch
        reveal(day)
        day.tap()
        capture("selected")
        let open = app.buttons["Explorer ma nuit"]
        reveal(open)
        open.tap()
        expect("Nuit du 12 au 13 décembre")
        expect(observation)
        tapPeriod(midpoint: 111.5, lane: 0)
        expect(firstWake)
        capture("first-wake")
        returnToSummary()
        app.buttons["Retour aux tendances"].tap()
        expect("Explorer ma nuit")
        XCTAssertTrue(day.isSelected)
        XCTAssertTrue(open.isHittable)
        capture("returned")
        checkAlternateNight()
    }

    func testLargeTrends() {
        continueAfterFailure = false
        app.launch()
        let trends = app.buttons["Tendances"]
        reveal(trends)
        trends.tap()
        expect("29 nuits complètes sur 31")
        capture("large-calendar")
        let day = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "dimanche 13 décembre 2026,")).firstMatch
        reveal(day)
        day.tap()
        let open = app.buttons["Explorer ma nuit"]
        reveal(open)
        capture("large-selected")
        open.tap()
        let back = app.buttons["Retour aux tendances"]
        reveal(back)
        back.tap()
        expect("Explorer ma nuit")
        XCTAssertTrue(day.isSelected)
        XCTAssertTrue(open.isHittable)
        capture("large-returned")
        checkAlternateNight()
    }

    func testLargeText() {
        continueAfterFailure = false
        app.launch()
        expect("7 heures 28 minutes de sommeil enregistré")
        expect("Données simulées")
        capture("large-summary")
        app.swipeUp()
        expect("Endormissement à 23:12")
        expect("Réveil à 07:04")
        capture("large-times")
        let explore = app.buttons["Explorer ma nuit"]
        reveal(explore)
        capture("large-phases")
        explore.tap()
        expect("Ma nuit")
        let next = app.buttons["Période suivante"]
        reveal(next)
        next.tap()
        expect("Période 3 sur 23, Sommeil léger, 00:17 – 00:50, 33 minutes sur 4 heures 7 minutes cette nuit")
        capture("large-detail")
        selectWakeAndReturn(captureName: "large-wake")
        expect("7 heures 28 minutes de sommeil enregistré")
        tapPeriod(midpoint: 111.5, lane: 0)
        expect(firstWake)
        expectWakeInViewport()
        capture("large-from-plot")
        returnToSummary()
    }
}
