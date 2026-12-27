# Aggregate observed nights by Paris calendar day

Status: Proposed

A trend must distinguish an observed night with zero sleep from a day without a usable recording. The report capability already determines whether a night is complete. Keep that decision in `summarizeNight` and aggregate its results in a pure [report model](../../src/features/report/model/trends.ts).

## Input and ownership

Call `summarizeTrends(period, entries)` with typed, in-memory pairs of an observation window and the unchanged result of `summarizeNight(window, samples)`. The model trusts that calculation for stages, durations and completeness. It checks the outer period bounds when available. External inputs still need [validation at their source](0005-runtime-validation.md). This decision adds no data source, storage, permissions, export or UI.

Use half-open windows in integer UTC epoch milliseconds, within UTC years 1000–9999. Assign a whole night to the Paris civil date of the **end instant**, even at exactly midnight or when the last observed stage is awake. For example, a window ending at 23:00 UTC on 31 December 2026 belongs to 1 January 2027. Validate the entire input before selecting days. Touching windows are valid. Overlaps and multiple windows ending on the same Paris date are ambiguous and raise a fixed `RangeError`. Supporting naps or merging recordings would require a separate rule.

## Calendar selection

Use inclusive Gregorian dates written as `YYYY-MM-DD` in years 1000–9999. Reject invalid dates and ranges outside those bounds. The caller supplies the anchor explicitly.

- A week ends on the anchor and includes the six preceding dates.
- One, three, six or twelve calendar months include the entire anchor month. Start on day one of the earliest month and end on the final day of the anchor month. A three-month selection anchored on 31 March 2024 covers 1 January through 31 March including 29 February. An anchor on 1 March produces the same dates. Days after the anchor can be absent.
- Custom selections cover one through 366 dates, enough for a leap year and a bounded daily series.

UTC midnights serve only as calendar indices. The Paris clock can skip or repeat an hour. Each duration comes from the actual elapsed milliseconds of its night.

## Daily series and denominator

Emit each date once, oldest first. Distinguish absent windows, empty windows, incomplete nights with gaps or unknown stages, and conflicts from inconsistent nights. Exclude all four from totals and means. Every complete night contributes once, including a fully awake night with zero sleep. Keep `core`, `deep`, `rem` and `awake` separate and retain sleep and stage totals in milliseconds. Divide each total by the count of complete nights without presentation rounding. With none, both total and mean are null. These descriptive values imply no score or medical interpretation.
