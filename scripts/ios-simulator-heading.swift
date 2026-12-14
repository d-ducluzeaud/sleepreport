import Foundation
import Vision

guard CommandLine.arguments.count == 2 else { exit(2) }
let screenshot = URL(fileURLWithPath: CommandLine.arguments[1])
let request = VNRecognizeTextRequest()
// Inspect the center where the heading renders, away from system chrome.
request.regionOfInterest = CGRect(x: 0.25, y: 0.25, width: 0.5, height: 0.5)
request.recognitionLevel = .fast
request.usesLanguageCorrection = false

do {
    try VNImageRequestHandler(url: screenshot).perform([request])
    let headingIsVisible = request.results?.contains { observation in
        // Ignore small labels that can be visible on the simulator Home Screen.
        observation.boundingBox.height >= 0.04 &&
            observation.topCandidates(1).first?.string == "SleepReport"
    } ?? false
    exit(headingIsVisible ? 0 : 1)
} catch {
    // Vision errors may include the screenshot path. Only return the failure status.
    exit(2)
}
