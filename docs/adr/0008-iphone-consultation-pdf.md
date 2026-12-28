# 0008 · Share the reviewed consultation as an in-memory PDF on iPhone

Proposed for the synthetic Minuit demonstration. Follow-up to [#76](https://github.com/d-ducluzeaud/sleepreport/issues/76).

## Context

A clinician needs a printable report with the same dates, coverage and optional readings as the patient's preview. The app already shares text. Reconstructing the report from a view or reading the year again could change its content or include fields the patient withdrew.

## Decision

Keep the existing selection, calculations and preview. The vitals feature projects only the approved display fields when the user requests the PDF. The iOS adapter passes a JSON string to a [local Expo module](https://docs.expo.dev/modules/autolinking/). A build without the module keeps text sharing. The web and Android routes need no PDF module.

Use [UIGraphicsPDFRenderer](https://developer.apple.com/documentation/uikit/uigraphicspdfrenderer) to draw selectable French text and tagged tables in memory. Put sleep on page one. Add a second page only for selected readings, with their own seven dates. Refuse an unsupported layout or overflow. Give the system share sheet one PDF representation through NSItemProvider. No temporary file, print dialog or remote conversion service is needed in the app.

## Consequences

The module requires a native rebuild. The fixed A4 layout covers the four synthetic periods and up to five series. New periods, dynamic data and localization require new layout checks. Test the TypeScript projection, PDFKit extraction and iOS share sheet separately. A dismissed sheet provides no delivery evidence. The system and recipients can retain copies.

The [security boundary](../security/consultation-export.md) and [review scenarios](../product/rapport-medecin.md) apply. This decision grants no access to HealthKit and no permission to share real data.
