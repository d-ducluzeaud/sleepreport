import Foundation
import PDFKit

// Simulator-only driver. Never bundle fixtures or write a PDF in the app.
func expect(_ condition: Bool, _ message: String) {
  guard condition else {
    FileHandle.standardError.write(Data((message + "\n").utf8))
    exit(1)
  }
}

func check(_ input: Data, pages: Int) throws -> String {
  let data = try ConsultationDocument.render(input)
  guard let pdf = PDFDocument(data: data), let text = pdf.string else {
    throw CocoaError(.fileReadCorruptFile)
  }
  expect(pdf.pageCount == pages, "Unexpected page count")
  for index in 0..<pages {
    let page = pdf.page(at: index)!
    expect(page.bounds(for: .mediaBox).size == CGSize(width: 595, height: 842), "Expected A4")
    expect(page.string?.contains("Données simulées") == true, "Missing provenance")
  }
  return text
}

func json(_ fields: [String: Any]) throws -> Data {
  try JSONSerialization.data(withJSONObject: fields)
}

let night = ["onset": "12 déc. 23:12", "wake": "13 déc. 07:04", "sleep": "7 h 28", "awake": "24 min"]
var report: [String: Any] = [
  "dates": "Du 7 au 13 décembre 2026", "summary": "Réveils en heure de Paris.",
  "disclaimer": "Données simulées. Ce relevé ne permet pas de poser un diagnostic.",
  "nights": Array(repeating: night, count: 7), "months": [], "readings": NSNull(),
  "unselected": "PRIVATE_MARKER"
]
let week = try check(json(report), pages: 1)
expect(week.contains("23:12") && week.contains("07:04") && !week.contains("PRIVATE_MARKER"),
       "Unexpected weekly content")
expect(!week.contains("Constantes"), "Unrequested readings")
let temperature: [String: Any] = [
  "title": "Température au poignet (écart)", "unit": "Écart en °C", "short": "°C",
  "count": 5, "values": ["−0,2", "0", "+0,1", "—", "N/D", "−0,1", "+0,2"]
]
var readings: [String: Any] = [
  "days": [7, 8, 9, 10, 11, 12, 13], "period": "Constantes du 7 au 13 décembre 2026 uniquement",
  "note": "Mesures fictives.", "series": [temperature]
]
report["readings"] = readings
let filled = try check(json(report), pages: 2)
for value in ["−0,2", "+0,1", "—", "N/D", "5/7", "°C", "Mesures fictives."] {
  expect(filled.contains(value), "Missing reading or legend")
}
expect(!filled.contains("Fréquence cardiaque"), "Unexpected optional field")
expect(!filled.contains("+0,1—"), "Missing value joined to the previous reading")
func reject(_ invalid: [String: Any]) throws {
  let input = try json(invalid)
  expect((try? ConsultationDocument.render(input)) == nil, "Expected rejection before sharing")
}
var annual = report
annual["dates"] = "Du 1er janvier au 31 décembre 2026"
annual["nights"] = []
annual["months"] = (1...12).map { month in
  ["label": "Mois \(month)", "coverage": "0/30", "sleep": "Non disponible", "awake": "Non disponible"]
}
let annualText = try check(json(annual), pages: 2)
expect(annualText.contains("Mois 12") && annualText.contains("Non disponible")
       && !annualText.contains("23:12"), "Missing final month or unexpected weekly detail")
var truncated = temperature
truncated["values"] = ["0"]
var invalid = readings
for series in [[], [truncated], Array(repeating: temperature, count: 6)] {
  invalid["series"] = series
  annual["readings"] = invalid
  try reject(annual)
}
readings["days"] = [7, 8, 9, 10, 11, 12, 14]
report["readings"] = readings
try reject(report)
report["readings"] = NSNull()
report["months"] = [["label": "Décembre", "coverage": "7/7", "sleep": "7 h", "awake": "20 min"]]
try reject(report)
report["months"] = []
report["summary"] = String(repeating: "trop long ", count: 95)
try reject(report)
print("PDFKit checks passed")
