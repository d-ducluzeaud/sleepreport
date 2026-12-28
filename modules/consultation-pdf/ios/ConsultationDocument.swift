import UIKit

private struct Report: Decodable {
  struct Night: Decodable {
    let onset, wake, sleep, awake: String
  }

  struct Month: Decodable {
    let label, coverage, sleep, awake: String
  }

  struct Readings: Decodable {
    struct Series: Decodable {
      let title, unit, short: String
      let count: Int
      let values: [String]
    }

    let period, note: String
    let days: [Int]
    let series: [Series]
  }

  let dates, summary, disclaimer: String
  let nights: [Night]
  let months: [Month]
  let readings: Readings?

  // Only the four fixed demonstration periods can fit this layout.
  var fitsTemplate: Bool {
    guard (nights.count == 7 && months.isEmpty)
      || (nights.isEmpty && [2, 6, 12].contains(months.count)) else { return false }
    guard let readings else { return true }
    return readings.days == Array(7...13) && (1...5).contains(readings.series.count)
      && readings.series.allSatisfy {
        $0.values.count == readings.days.count && (0...readings.days.count).contains($0.count)
      }
  }
}

enum ConsultationDocument {
  enum Failure: Error { case invalidReport }

  static func render(_ input: Data) throws -> Data {
    guard input.count <= 16_384, let report = try? JSONDecoder().decode(Report.self, from: input),
          report.fitsTemplate else { throw Failure.invalidReport }
    let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 595, height: 842))
    var fits = true
    let pdf = renderer.pdfData { context in
      let page = Page(context: context)
      page.start(report, number: 1)
      page.sleep(report)
      page.finish(report, number: 1)
      if let readings = report.readings {
        page.start(report, number: 2)
        page.measurements(readings)
        page.finish(report, number: 2)
      }
      fits = page.fits
    }
    guard fits, !pdf.isEmpty else { throw Failure.invalidReport }
    return pdf
  }
}

// All positions are in points on a portrait A4 page. Reject overflow instead of
// sharing a truncated value or silently dropping a row.
private final class Page {
  let context: UIGraphicsPDFRendererContext
  private(set) var fits = true
  private let ink = UIColor(red: 0.06, green: 0.11, blue: 0.23, alpha: 1)
  private let accent = UIColor(red: 0.22, green: 0.23, blue: 0.58, alpha: 1)
  private let tint = UIColor(red: 0.94, green: 0.95, blue: 1, alpha: 1)

  init(context: UIGraphicsPDFRendererContext) {
    self.context = context
  }

  private func text(_ value: String, _ x: CGFloat, _ y: CGFloat, _ width: CGFloat,
                    _ size: CGFloat = 12, height: CGFloat = 19,
                    bold: Bool = false, color: UIColor? = nil, tag: CGPDFTagType = .paragraph) {
    let attrs: [NSAttributedString.Key: Any] = [
      .font: UIFont.monospacedDigitSystemFont(ofSize: size, weight: bold ? .semibold : .regular),
      .foregroundColor: color ?? ink
    ]
    let string = value as NSString
    let rect = CGRect(x: x, y: y, width: width, height: height)
    let options: NSStringDrawingOptions = [.usesLineFragmentOrigin, .usesFontLeading]
    let bounds = string.boundingRect(with: CGSize(width: width, height: .greatestFiniteMagnitude),
                                     options: options, attributes: attrs, context: nil)
    guard !value.isEmpty, ceil(bounds.height) <= height, ceil(bounds.width) <= width else {
      fits = false
      return
    }
    let properties = [CGPDFTagProperty.languageText.rawValue: "fr-FR" as CFString] as CFDictionary
    CGPDFContextBeginTag(context.cgContext, tag, properties)
    string.draw(with: rect, options: options, attributes: attrs, context: nil)
    CGPDFContextEndTag(context.cgContext)
  }

  private func band(_ y: CGFloat, height: CGFloat, color: UIColor) {
    color.setFill()
    UIBezierPath(roundedRect: CGRect(x: 36, y: y, width: 523, height: height),
                 cornerRadius: 6).fill()
  }

  func start(_ report: Report, number: Int) {
    context.beginPage()
    text("MINUIT    /    SleepReport", 40, 35, 310, 12, bold: true, color: accent)
    text("Données simulées", 441, 35, 120, 12, bold: true, color: accent)
    text(number == 1 ? "Rapport médecin" : "Constantes sélectionnées",
         40, 65, 515, 26, height: 38, bold: true, tag: .header1)
    text(report.dates + " · Réveils en heure de Paris", 40, 108, 515, 13)
  }

  func finish(_ report: Report, number: Int) {
    band(772, height: 2, color: tint)
    text(report.disclaimer, 40, 786, 447, 11)
    text("\(number) / \(report.readings == nil ? 1 : 2)", 516, 786, 40, 11, bold: true)
  }

  func sleep(_ report: Report) {
    band(150, height: 116, color: tint)
    text("Synthèse", 52, 164, 490, 14, bold: true, color: accent, tag: .header2)
    text(report.summary, 52, 191, 490, 12, height: 66)

    let weekly = !report.nights.isEmpty
    text(weekly ? "Détail par nuit" : "Moyennes par nuit complète",
         40, 292, 515, 16, height: 24, bold: true, tag: .header2)
    let rows = weekly
      ? [["Endormissement", "Réveil", "Sommeil", "Éveil cumulé"]]
        + report.nights.map { [$0.onset, $0.wake, $0.sleep, $0.awake] }
      : [["Réveils", "Nuits complètes", "Sommeil", "Éveil cumulé"]]
        + report.months.map { [$0.label, $0.coverage, $0.sleep, $0.awake] }
    let edges: [CGFloat] = [46, 187, 325, 443, 559]
    CGPDFContextBeginTag(context.cgContext, .table, [:] as CFDictionary)
    for (index, row) in rows.enumerated() {
      let y = 332 + CGFloat(index) * 32
      if index.isMultiple(of: 2) { band(y, height: 32, color: index == 0 ? ink : tint) }
      CGPDFContextBeginTag(context.cgContext, .tableRow, [:] as CFDictionary)
      for (column, field) in row.enumerated() {
        text(field, edges[column], y + 8, edges[column + 1] - edges[column] - 6, 12,
             bold: index == 0, color: index == 0 ? .white : ink,
             tag: index == 0 ? .tableHeaderCell : .tableDataCell)
      }
      CGPDFContextEndTag(context.cgContext)
    }
    CGPDFContextEndTag(context.cgContext)
  }

  func measurements(_ readings: Report.Readings) {
    text(readings.period, 40, 149, 515, 14, bold: true, color: accent, tag: .header2)
    text(readings.note, 40, 174, 515, 11, height: 30)
    text("—  Non mesuré      N/D  Mesure invalide", 40, 205, 515, 11)
    for (index, series) in readings.series.enumerated() {
      let y = 244 + CGFloat(index) * 104
      text(series.title + " · " + series.short, 40, y, 397, 13, bold: true, tag: .header2)
      text("\(series.count)/7 nuits", 486, y, 72, 12, bold: true, color: accent)
      text(series.unit, 40, y + 20, 515, 11)
      band(y + 41, height: 49, color: tint)
      CGPDFContextBeginTag(context.cgContext, .table, [:] as CFDictionary)
      for header in [true, false] {
        CGPDFContextBeginTag(context.cgContext, .tableRow, [:] as CFDictionary)
        for (column, day) in readings.days.enumerated() {
          // PDFKit can join a standalone dash to the preceding number on copy.
          let field = header ? "\(day) déc." : "\u{00a0}" + series.values[column]
          text(field, 48 + CGFloat(column) * 74, y + (header ? 46 : 65), 62, header ? 11 : 13,
               bold: !header, color: header ? accent : ink,
               tag: header ? .tableHeaderCell : .tableDataCell)
        }
        CGPDFContextEndTag(context.cgContext)
      }
      CGPDFContextEndTag(context.cgContext)
    }
  }
}
