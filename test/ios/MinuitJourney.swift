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

    private func reveal(_ button: XCUIElement, up: Bool = true) {
        for _ in 0..<6 {
            if button.isHittable { return }
            if up { app.swipeUp() } else { app.swipeDown() }
        }
        XCTAssertTrue(button.isHittable)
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
        expect("Nuit observée, 7 heures 52 minutes")
        expect("Temps d’éveil, 24 minutes")
        capture("overview")
        let explore = app.buttons["Explorer ma nuit"]
        reveal(explore)
        for label in ["Sommeil léger, 4 heures 7 minutes", "Sommeil profond, 1 heure 46 minutes",
                      "Sommeil paradoxal, 1 heure 35 minutes", "Éveil, 24 minutes"] {
            expect(label)
        }
        capture("phases")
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
        let row = app.buttons["Période 5 sur 23, 01:01 – 01:06, Éveil, 5 minutes"]
        reveal(row)
        row.tap()
        expect("Période 5 sur 23, Éveil, 01:01 – 01:06, 5 minutes sur 24 minutes cette nuit")
        XCTAssertTrue(row.isSelected)
        capture("selection")
        let back = app.buttons["Retour au résumé"]
        reveal(back, up: false)
        back.tap()
        expect("Nuit observée, 7 heures 52 minutes")
        let graph = app.buttons["Explorer la chronologie de 23:12 à 07:04"]
        reveal(graph)
        graph.tap()
        expect("Période 2 sur 23, Sommeil profond, 23:36 – 00:17, 41 minutes sur 1 heure 46 minutes cette nuit")
        // On the default-size portrait iPhones, tap the middle of the seventh period.
        let chart = find("Chronologie").frame
        app.coordinate(withNormalizedOffset: .zero)
            .withOffset(CGVector(dx: app.frame.width * 0.48, dy: chart.maxY + 120)).tap()
        expect("Période 7 sur 23, Sommeil profond, 01:33 – 02:07, 34 minutes sur 1 heure 46 minutes cette nuit")
        back.tap()
        expect("Nuit observée, 7 heures 52 minutes")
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
        let back = app.buttons["Retour au résumé"]
        reveal(back, up: false)
        back.tap()
        expect("SleepReport")
        expect("7 heures 28 minutes de sommeil enregistré")
    }
}
