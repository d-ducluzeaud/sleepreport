import Foundation
import Vision

guard CommandLine.arguments.count == 2 else { exit(2) }
let screenshot = URL(fileURLWithPath: CommandLine.arguments[1])
let handler = VNImageRequestHandler(url: screenshot)

func label(_ region: CGRect) -> VNRecognizeTextRequest {
    let request = VNRecognizeTextRequest()
    request.regionOfInterest = region
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["fr-FR", "en-US"]
    request.usesLanguageCorrection = false
    return request
}

func contains(_ request: VNRecognizeTextRequest, _ text: String) -> Bool {
    request.results?.contains { observation in
        // Observations are relative to the search region. Reject tiny icon labels.
        observation.boundingBox.height * request.regionOfInterest.height >= 0.014 &&
            observation.topCandidates(1).first?.string == text
    } ?? false
}

// Vision uses a bottom-left origin. Exclude the wave logo and system status bar.
let title = label(CGRect(x: 0.125, y: 0.8, width: 0.45, height: 0.15))
// Loading and error states share the title but never show the sleep caption.
let report = label(CGRect(x: 0.02, y: 0.53, width: 0.58, height: 0.25))
do {
    try handler.perform([title, report])
    exit(contains(title, "SleepReport") && contains(report, "Sommeil enregistré") ? 0 : 1)
} catch {
    // Vision errors may include the screenshot path. Only return the failure status.
    exit(2)
}
