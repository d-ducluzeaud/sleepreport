# Consultation exports

## Minuit in the app

The web route `/consultation` offers print, TXT and CSV only from the reviewed synthetic snapshot. The native app shares text on explicit request. An iPhone build containing the local module also offers PDF sharing after preview. All outputs exclude the journal. All five optional readings start off. Editing removes the preview, and returning from the browser cache resets the selection. These actions cannot retract a file already downloaded or shared. The browser or recipient may keep copies.

CSV uses only the selected typed fields. It neither reads the year again nor parses display labels to recover numbers. A click creates a UTF-8 file with a BOM, semicolon delimiters and CRLF rows. The writer quotes every field, doubles embedded quotes, collapses control characters and whitespace, and prefixes formula-like text with an apostrophe. Only typed numbers use decimal commas and numeric signs. The temporary object URL is scheduled for revocation even if the click fails. No application storage, clipboard, upload or permission change is involved.

Check the [patient and clinician scenarios](../product/rapport-medecin.md) alongside the four periods and 32 selections in `test/report/consultation-sleep.test.ts`. After cancellation, withdrawal or history restoration, verify that no stale snapshot is downloadable.

## Standalone browser pilot

[Issue #76](https://github.com/d-ducluzeaud/sleepreport/issues/76) is an isolated browser experiment. Open [index.html](../../prototypes/export/index.html) directly from disk with JavaScript enabled, even when offline. The file embeds all its code and synthetic values. Do not send the HTML itself as a report. Its source includes every optional field.

## What leaves the page

The 14 rows represent mornings in Paris from 1 to 14 June 2026. Each row gives the date and recorded minutes asleep and awake. The 4th and 11th have no observations. The optional onset includes the day and month because sleep can start before or after midnight. An unanswered journal question differs from a negative answer. No medical calculation is involved.

Both options start unchecked. **Vérifier le relevé** constructs one table of selected fields in memory. Preview and print use text nodes. TXT and CSV serialize that same table. **Modifier la sélection** removes it before changes. **Annuler** also clears the options. Returning to the page resets the selection. No report is printable before preview.

- **Imprimer ou enregistrer en PDF** opens the browser dialog. Select a local PDF destination and turn off browser headers and footers to keep the local path off the page.
- **Télécharger le texte** requests a UTF-8 file with one line per morning.
- **Télécharger le CSV** requests a UTF-8 file with a BOM, semicolon separators, quoted fields and CRLF rows. Both text formats collapse control characters and whitespace. The CSV writer doubles quotes and prefixes formula-like cells with an apostrophe. Import dates as text to preserve their French formatting.

The page has no external data input, network calls, storage, analytics, clipboard access or sharing API. It schedules download URL revocation after each use. The browser controls printing and downloads. It may keep history or write files without asking. A printer, synchronized folder or subsequent recipient can retain a copy. Cancellation cannot recall existing copies, and the page cannot confirm completion.

## Verify offline

In CI, `npm test` runs the export tests after the harness and app coverage checks. To run just the export tests from the repository root with Node.js 24, use the following command.

```sh
node --test prototypes/export/export.test.mjs
```

These tests exercise the embedded scripts with browser operations simulated. In a browser, check all four selections against the preview, printable page, TXT and CSV. Confirm that print has no report before preview or after cancellation, no output begins on selection or cancellation, and the network panel shows no external requests. Check keyboard navigation, narrow screens and enlarged text.

## iPhone PDF demonstration

[ADR 0008](../adr/0008-iphone-consultation-pdf.md) limits the handoff to synthetic display strings and table structure. No raw samples, journal, hidden series, contact, destination or filesystem path crosses the bridge. The native decoder is internal to the app. It checks size, shape, date columns and layout fit. It relies on the typed projection for the meaning of the values and the user's selection. Never expose it as an external document reader.

The user must first review the report, then press **Partager le PDF**. Both share actions lock during handoff. A failed operation displays a fixed retry message. The app neither writes a file nor logs the payload or the system error. It offers one PDF to the system with a neutral suggested name. The OS can request the data for preview and may stage copies. A user-selected service may upload, retain or forward the file. Dismissal cannot recall it. No delivery receipt is inferred.

Use only the dedicated synthetic simulator. With a booted simulator selected by UDID in `SIMULATOR_ID`, run the isolated PDFKit checks from the repository root on Apple silicon.

```sh
out=$(mktemp -d)
module=modules/consultation-pdf
xcrun --sdk iphonesimulator swiftc -sdk "$(xcrun --sdk iphonesimulator --show-sdk-path)" \
  -target arm64-apple-ios16.4-simulator "$module/ios/ConsultationDocument.swift" \
  "$module/tests/main.swift" -o "$out/check"
xcrun simctl spawn "$SIMULATOR_ID" "$out/check"
```

The simulator checks are local. Linux CI covers the projection and mocked handoff. The current Swift CodeQL pilot compiles only the Vision helper.

## Before any real-data export

Keep real-data export disabled pending [human review](approval-policy.md). Agree on recipients, eligible fields, retention, file protection and cancellation behavior before enabling an adapter. Keep HealthKit and permission changes separate.

1. Have the feature construct a typed, allowlisted snapshot with explicit units, time zone and provenance. Start with optional fields off each time. Invalidate the preview if data or selection changes. Send only the reviewed snapshot to the chosen formatter.
2. Use a narrow platform port for a user-initiated system destination picker. Keep values out of logs, URLs, filenames, metadata, clipboard and diagnostics. Explain that copies can outlive the app and go to third-party services.
3. Prefer in-memory output. If a temporary file is necessary, require private encrypted storage excluded from backups, scoped read access and deletion on completion, failure or cancellation. Clean up abandoned files on restart. Test interruption, permission denial, stale previews, spreadsheet handling and recipient access with synthetic data on each target platform before seeking approval.
