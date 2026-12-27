import { beforeEach, expect, jest, test } from "@jest/globals";
import { render, screen, fireEvent, within } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { AccessibilityInfo, ScrollView, useWindowDimensions } from "react-native";
import minuit from "../../../../fixtures/medical/synthetic-minuit.json";
import { summarizeNight, type Observation } from "../model/night";
import { presentNight } from "./night";
import { ReportScreen } from "./report-screen";

jest.mock("react-native", () => {
  const mock = { useWindowDimensions: jest.fn<typeof useWindowDimensions>() };
  // Inherit React Native's lazy getters without invoking them.
  Object.setPrototypeOf(mock, jest.requireActual<object>("react-native"));
  return mock;
});

beforeEach(() => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, fontScale: 1, scale: 2 });
});
const window = {
  startMs: Date.parse("2026-12-12T22:12:00Z"),
  endMs: Date.parse("2026-12-13T06:04:00Z"),
  timeZone: "Europe/Paris",
} as const;
const samples = minuit.samples.map(({ start, end, stage }) => ({
  startMs: Date.parse(start),
  endMs: Date.parse(end),
  stage,
}));
function prepare(
  observations: readonly Observation[],
  startMs: number = window.startMs,
  endMs: number = window.endMs,
) {
  const request = { ...window, startMs, endMs };
  const state = presentNight(request, summarizeNight(request, observations));
  if (state.status !== "ready") throw new Error("Expected a recorded night");
  return state.report;
}
const report = prepare(samples);

const overview = <ReportScreen state={{ status: "ready", report }} />;
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 44, bottom: 34, left: 0, right: 0 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}
const segment = (index: number) =>
  screen.getByTestId(`segment-${index}`, { includeHiddenElements: true });
function button(name: string) {
  return screen.getByRole("button", { name });
}

test("keeps the landscape edge to edge when the padded report changes width", async () => {
  await render(<ReportScreen state={{ status: "empty" }} />, { wrapper });
  for (const [width, expectedWidth] of [
    [320, 320],
    [402, 402],
    [780, 520],
  ] as const) {
    await fireEvent(screen.getByTestId("report"), "layout", { nativeEvent: { layout: { width } } });
    expect(screen.getByTestId("night-sky")).toHaveStyle({ width: expectedWidth });
  }
});

test("reserves the moon side of the landscape for a cross-year title until it stacks", async () => {
  const startMs = Date.parse("2025-12-31T22:30:00Z");
  const endMs = startMs + 3_600_000;
  const night = prepare([{ startMs, endMs, stage: "deep" }], startMs, endMs);
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  const title = "Nuit du 31 décembre 2025 au 1 janvier 2026";
  expect(screen.getByText(title)).toHaveStyle({ maxWidth: "65%" });
  await fireEvent(screen.getByTestId("report"), "layout", {
    nativeEvent: { layout: { width: 320 } },
  });
  expect(screen.getByText(title)).not.toHaveStyle({ maxWidth: "65%" });
});

test("shows the simulated Minuit night with all four totals and both times", async () => {
  await render(overview, { wrapper });
  expect(screen.getByRole("header", { name: "SleepReport" })).toBeVisible();
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByText("Données simulées")).toHaveStyle({ backgroundColor: "#303961" });
  const total = screen.getByLabelText("7 heures 28 minutes de sommeil enregistré");
  expect(total).toBeVisible();
  expect(within(total).getByText("Sommeil enregistré")).toBeVisible();
  expect(within(total).getByText("7 h 28")).toBeVisible();
  for (const text of [
    "Nuit du 12 au 13 décembre",
    "7 h 52 d’observation, dont 24 min d’éveil",
    "Sommeil léger",
    "Sommeil profond",
    "Sommeil paradoxal",
    "4 h 07",
    "1 h 46",
    "1 h 35",
  ]) {
    expect(screen.getByText(text)).toBeVisible();
  }
  expect(screen.getAllByText("24 min")).toHaveLength(2);
  expect(screen.getByLabelText("Éveil, 24 minutes")).toBeVisible();
  for (const label of [
    "7 heures 52 minutes d’observation, dont 24 minutes d’éveil",
    "Sommeil léger, 4 heures 7 minutes",
    "Sommeil profond, 1 heure 46 minutes",
    "Sommeil paradoxal, 1 heure 35 minutes",
  ]) {
    expect(screen.getByLabelText(label)).toBeVisible();
  }
  expect(screen.queryByText(/Passage à l’heure/)).toBeNull();
  expect(screen.getByLabelText("Endormissement à 23:12")).toBeVisible();
  expect(screen.getByLabelText("Réveil à 07:04")).toBeVisible();
});

test("places a single short exploration action beside the phases heading with a full touch target", async () => {
  await render(overview, { wrapper });
  const explore = button("Explorer ma nuit");
  expect(within(explore).getByText("Explorer")).toBeVisible();
  expect(explore).toHaveStyle({ minHeight: 44, minWidth: 44 });
  const heading = screen.getByRole("header", { name: "Phases de la nuit" });
  expect(heading.parent).toContainElement(explore);
  expect(heading.parent).toHaveStyle({ flexDirection: "row", flexWrap: "wrap" });
});

async function tapPlot(width: number, locationX: number, locationY: number) {
  const plot = screen.getByTestId("timeline-plot");
  await fireEvent(plot, "layout", { nativeEvent: { layout: { width } } });
  await fireEvent.press(plot, { nativeEvent: { locationX, locationY } });
}

test("opens the short wake from the summary, then lets the user return and start at period two", async () => {
  await render(overview, { wrapper });
  await tapPlot(330, (111.5 / 472) * 330 - 4, 8);
  expect(button("Période 5 sur 23, 01:01 – 01:06, Éveil, 5 minutes")).toBeSelected();
  expect(screen.getByText("sur 24 min cette nuit")).toBeVisible();
  expect(within(button("Retour au résumé")).getByText("Résumé")).toBeVisible();
  expect(
    within(screen.getByTestId("report-scroll")).queryByRole("button", { name: "Retour au résumé" }),
  ).toBeNull();
  await fireEvent.press(button("Retour au résumé"));
  await fireEvent.press(button("Explorer la chronologie de 23:12 à 07:04"));
  expect(button("Période 2 sur 23, 23:36 – 00:17, Sommeil profond, 41 minutes")).toBeSelected();
});

test("opens the first period on touch, but defaults to the second on VoiceOver activation", async () => {
  await render(overview, { wrapper });
  await tapPlot(330, 5, 46);
  expect(button("Période précédente")).toBeDisabled();
  await fireEvent.press(button("Retour au résumé"));
  await fireEvent(button("Explorer la chronologie de 23:12 à 07:04"), "accessibilityTap");
  await fireEvent(button("Afficher la période sélectionnée"), "accessibilityTap");
  expect(button("Période 2 sur 23, 23:36 – 00:17, Sommeil profond, 41 minutes")).toBeSelected();
});

// React Native’s Jest preset shares the imperative methods on its mock prototype.
const scrollMock: { prototype: React.ComponentRef<typeof ScrollView> } = ScrollView;

test("reveals the tapped card once on a compact screen, but keeps generic exploration at the top", async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 375, height: 667, fontScale: 2, scale: 2 });
  const scrollTo = jest.mocked(scrollMock.prototype.scrollTo).mockClear();
  await render(overview, { wrapper });
  await tapPlot(330, 78, 8);
  const wake = screen.getByLabelText(/^Période 5 sur 23, Éveil,/);
  expect(scrollTo).not.toHaveBeenCalled();
  await fireEvent(wake, "layout", { nativeEvent: { layout: { y: 765 } } });
  expect(scrollTo).toHaveBeenCalledWith({ y: 765, animated: false });
  await fireEvent(wake, "layout", { nativeEvent: { layout: { y: 847 } } });
  expect(scrollTo).toHaveBeenCalledTimes(1);

  for (const label of ["Explorer ma nuit", "Explorer la chronologie de 23:12 à 07:04"]) {
    await fireEvent.press(button("Retour au résumé"));
    await fireEvent.press(button(label));
    const deep = screen.getByLabelText(/^Période 2 sur 23, Sommeil profond,/);
    await fireEvent(deep, "layout", { nativeEvent: { layout: { y: 765 } } });
    expect(scrollTo).toHaveBeenCalledTimes(1);
  }
});

test("keeps the graph visible when opening a period at regular size", async () => {
  const scrollTo = jest.mocked(scrollMock.prototype.scrollTo).mockClear();
  await render(overview, { wrapper });
  await tapPlot(330, 78, 8);
  const wake = screen.getByLabelText(/^Période 5 sur 23, Éveil,/);
  await fireEvent(wake, "layout", { nativeEvent: { layout: { y: 440 } } });
  await fireEvent(screen.getByTestId("report"), "layout", {
    nativeEvent: { layout: { width: 320 } },
  });
  await fireEvent(wake, "layout", { nativeEvent: { layout: { y: 765 } } });
  expect(scrollTo).not.toHaveBeenCalled();
});

test("explores every period, stops at both ends and returns to the summary", async () => {
  await render(overview, { wrapper });
  await fireEvent.press(button("Explorer ma nuit"));
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByText("12 – 13 décembre 2026 · Paris")).toBeVisible();
  expect(screen.getByText("Période 2 sur 23", { includeHiddenElements: true })).not.toBeNull();
  const total = screen.getByLabelText("7 heures 28 minutes de sommeil enregistré");
  expect(within(total).getByText("7 h 28")).toBeVisible();
  const awake = screen.getByLabelText("Temps d’éveil, 24 minutes");
  expect(within(awake).getByText("24 min")).toBeVisible();
  const selected = screen.getByLabelText(
    "Période 2 sur 23, Sommeil profond, 23:36 – 00:17, 41 minutes sur 1 heure 46 minutes cette nuit",
  );
  expect(within(selected).getByText("41 min")).toBeVisible();
  expect(within(selected).getByText("sur 1 h 46 cette nuit")).toBeVisible();
  await fireEvent(selected, "layout", { nativeEvent: { layout: { y: 500 } } });
  for (const [index, period] of report.periods.entries()) {
    expect(
      screen.getByRole("button", {
        name: new RegExp(`^Période ${index + 1} sur 23, ${period.range},`),
      }),
    ).toBeVisible();
  }
  await tapPlot(235, (111.5 / 472) * 235 + 4, 30);
  const wake = screen.getByLabelText(
    "Période 5 sur 23, Éveil, 01:01 – 01:06, 5 minutes sur 24 minutes cette nuit",
  );
  expect(within(wake).getByText("5 min")).toBeVisible();
  expect(within(wake).getByText("sur 24 min cette nuit")).toBeVisible();
  await fireEvent.press(button("Période 2 sur 23, 23:36 – 00:17, Sommeil profond, 41 minutes"));
  const deep = button("Période 2 sur 23, 23:36 – 00:17, Sommeil profond, 41 minutes");
  expect(deep).toBeSelected();
  expect(screen.getByText("sur 1 h 46 cette nuit")).toBeVisible();
  await fireEvent.press(button("Période précédente"));
  expect(screen.getByText("sur 4 h 07 cette nuit")).toBeVisible();
  expect(button("Période précédente")).toBeDisabled();
  expect(deep).not.toBeSelected();
  await fireEvent.press(button("Période suivante"));
  expect(deep).toBeSelected();
  await fireEvent.press(button("Période 23 sur 23, 06:44 – 07:04, Sommeil léger, 20 minutes"));
  expect(screen.getByText("Période 23 sur 23", { includeHiddenElements: true })).not.toBeNull();
  expect(button("Période suivante")).toBeDisabled();
  await fireEvent.press(button("Retour au résumé"));
  expect(button("Explorer ma nuit")).toBeVisible();
});

test.each([
  ["loading", "Chargement de la nuit…"],
  ["empty", "Aucune donnée pour cette nuit"],
  ["conflict", "Données incohérentes"],
  ["error", "Impossible de charger la nuit"],
] as const)(
  "replaces the full detail with %s and only offers retry after a failure",
  async (status, title) => {
    const retry = jest.fn();
    const { rerender } = await render(overview, { wrapper });
    await fireEvent.press(button("Explorer la chronologie de 23:12 à 07:04"));
    await rerender(<ReportScreen state={{ status, onRetry: retry }} />);
    expect(screen.getByText(title)).toBeVisible();
    expect(screen.getByText("Données simulées")).toBeVisible();
    expect(screen.queryByText("Chronologie")).toBeNull();
    expect(screen.queryByText(/23:12|7 h 28|24 min|07:04/)).toBeNull();
    if (status === "error") {
      await fireEvent.press(button("Réessayer"));
      expect(retry).toHaveBeenCalledTimes(1);
    } else {
      expect(screen.queryByRole("button")).toBeNull();
    }
    await rerender(overview);
    expect(button("Explorer ma nuit")).toBeVisible();
  },
);

test("uses observation bounds on the chart even when the night begins and ends awake", async () => {
  const before = window.startMs - 120000;
  const after = window.endMs + 180000;
  const bounded = prepare(
    [
      { startMs: before, endMs: window.startMs, stage: "awake" },
      ...samples,
      { startMs: window.endMs, endMs: after, stage: "awake" },
    ],
    before,
    after,
  );
  await render(<ReportScreen state={{ status: "ready", report: bounded }} />, { wrapper });
  await fireEvent.press(button("Explorer la chronologie de 23:10 à 07:07"));
  expect(screen.queryByText(/Passage à l’heure/)).toBeNull();
  expect(screen.getByLabelText("Endormissement à 23:12")).toBeVisible();
  expect(screen.getByLabelText("Réveil à 07:04")).toBeVisible();
  expect(screen.getByText("23:10", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByText("07:07", { includeHiddenElements: true })).toBeOnTheScreen();
});

test("resets a stale selection when the same night shrinks to one period on a narrow phone with large type", async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 320, height: 640, fontScale: 2, scale: 2 });
  const single = prepare([{ ...window, stage: "core" }]);
  const { rerender } = await render(overview, { wrapper });
  await fireEvent(screen.getByTestId("report"), "layout", {
    nativeEvent: { layout: { width: 320 } },
  });
  expect(screen.getByTestId("night-sky")).toHaveStyle({ alignSelf: "center", width: 320 });
  await fireEvent.press(button("Explorer ma nuit"));
  await fireEvent.press(button("Période 23 sur 23, 06:44 – 07:04, Sommeil léger, 20 minutes"));
  await rerender(<ReportScreen state={{ status: "ready", report: single }} />);
  expect(screen.getByText("Période 1 sur 1", { includeHiddenElements: true })).not.toBeNull();
  expect(screen.queryByText("20 min")).toBeNull();
  expect(screen.queryByText(/cette nuit/)).toBeNull();
  expect(button("Période précédente")).toBeDisabled();
  expect(button("Période suivante")).toBeDisabled();
  expect(
    button("Période 1 sur 1, 23:12 – 07:04, Sommeil léger, 7 heures 52 minutes"),
  ).toBeSelected();
  await rerender(overview);
  expect(screen.getByText("Période 2 sur 23", { includeHiddenElements: true })).not.toBeNull();
  expect(button("Période 23 sur 23, 06:44 – 07:04, Sommeil léger, 20 minutes")).not.toBeSelected();
});

test("separates missing and unclassified time from observed wakefulness", async () => {
  const start = window.startMs;
  const minute = 60_000;
  const night = prepare([
    { startMs: start, endMs: start + 10 * minute, stage: "awake" },
    { startMs: start + 20 * minute, endMs: start + 35 * minute, stage: "unclassified" },
    { startMs: start + 35 * minute, endMs: window.endMs, stage: "deep" },
  ]);
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  expect(screen.getByText("Nuit incomplète")).toBeVisible();
  expect(screen.getByText("Durée sans données : 10 min")).toBeVisible();
  expect(screen.getByText("Phase inconnue : 15 min")).toBeVisible();
  expect(screen.getByLabelText("Durée sans données, 10 minutes")).toBeVisible();
  expect(screen.getByLabelText("Phase inconnue, 15 minutes")).toBeVisible();
  expect(screen.getByLabelText("Éveil, 10 minutes")).toBeVisible();
  expect(screen.queryByText("Sommeil léger")).toBeNull();
  expect(screen.queryByText("Sommeil enregistré")).toBeNull();
  expect(screen.queryByText(/d’observation/)).toBeNull();
  expect(screen.queryByLabelText(/d’observation/)).toBeNull();
  expect(screen.queryByLabelText(/Endormissement à/)).toBeNull();
  await fireEvent.press(button("Explorer ma nuit"));
  expect(
    screen.getByLabelText("Période 2 sur 4, Sans données, 23:22 – 23:32, 10 minutes"),
  ).toBeVisible();
  const centers = [2, 7, 13, 105] as const;
  for (const index of [1, 0, 1, 2, 3, 2, 1] as const) {
    await tapPlot(236, centers[index], 30);
    expect(screen.queryByText(/cette nuit/)).toBeNull();
    expect(screen.queryByLabelText(/cette nuit/)).toBeNull();
    expect(
      screen.getByText(`Période ${index + 1} sur 4`, { includeHiddenElements: true }),
    ).not.toBeNull();
    for (const [i, minutes] of [10, 10, 15, 437].entries()) {
      expect(segment(i)).toHaveStyle({ flex: minutes * minute });
      expect(segment(i)).not.toHaveStyle({ position: "absolute" });
    }
    if (index === 1 || index === 2) {
      const label =
        index === 1
          ? "Période 2 sur 4, 23:22 – 23:32, Sans données, 10 minutes"
          : "Période 3 sur 4, 23:32 – 23:47, Phase inconnue, 15 minutes";
      expect(button(label)).toBeSelected();
      const outline = screen.getByTestId("gap-outline", { includeHiddenElements: true });
      expect(segment(index)).toContainElement(outline);
      expect(outline).toHaveProp("pointerEvents", "none");
      expect(outline).toHaveStyle({ position: "absolute", borderWidth: 2 });
    }
  }
  expect(screen.queryByText("Sommeil")).toBeNull();
});

test("fills a 30-second timeline with a single period or proportional periods and a gap", async () => {
  const { startMs } = window;
  const endMs = startMs + 30_000;
  const full = prepare([{ startMs, endMs, stage: "deep" }], startMs, endMs);
  const partial = prepare(
    [
      { startMs, endMs: startMs + 5_000, stage: "core" },
      { startMs: startMs + 15_000, endMs, stage: "deep" },
    ],
    startMs,
    endMs,
  );
  await render(<ReportScreen state={{ status: "ready", report: full }} />, { wrapper });
  expect(segment(0)).toHaveStyle({ flex: 30_000 });
  expect(
    screen.getByLabelText("moins d’une minute d’observation, dont 0 minute d’éveil"),
  ).toBeVisible();
  expect(screen.getByLabelText("Sommeil profond, moins d’une minute")).toBeVisible();
  expect(screen.getByLabelText("Éveil, 0 minute")).toBeVisible();
  expect(screen.getByText("< 1 min d’observation, dont 0 min d’éveil")).toBeVisible();
  await screen.rerender(<ReportScreen state={{ status: "ready", report: partial }} />);
  expect(screen.getByLabelText("Durée sans données, moins d’une minute")).toBeVisible();
  expect(segment(0)).toHaveStyle({ flex: 5_000 });
  expect(segment(1)).toHaveStyle({ flex: 10_000 });
  expect(segment(2)).toHaveStyle({ flex: 15_000 });
  await fireEvent.press(button("Explorer ma nuit"));
  expect(
    screen.getByLabelText("Période 2 sur 3, Sans données, 23:12 – 23:12, moins d’une minute"),
  ).toBeVisible();
  expect(button("Période 2 sur 3, 23:12 – 23:12, Sans données, moins d’une minute")).toBeSelected();
});

test("shows and announces less than a minute of sleep on the summary and detail", async () => {
  const end = window.startMs + 30_000;
  const night = prepare([
    { startMs: window.startMs, endMs: end, stage: "core" },
    { startMs: end, endMs: window.endMs, stage: "awake" },
  ]);
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  for (const detail of [false, true]) {
    if (detail) await fireEvent.press(button("Explorer ma nuit"));
    const total = screen.getByLabelText("Moins d’une minute de sommeil enregistré");
    expect(total).toBeVisible();
    expect(within(total).getByText("< 1 min")).toBeVisible();
    expect(screen.queryByText("0 h 00")).toBeNull();
    expect(screen.queryByText("Aucun sommeil enregistré")).toBeNull();
  }
});

test("relates a sub-minute period to its phase total without rounding each period first", async () => {
  const { startMs } = window;
  const endMs = startMs + 90_000;
  const night = prepare(
    [
      { startMs, endMs: startMs + 30_000, stage: "deep" },
      { startMs: startMs + 30_000, endMs: startMs + 60_000, stage: "awake" },
      { startMs: startMs + 60_000, endMs, stage: "deep" },
    ],
    startMs,
    endMs,
  );
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  await fireEvent.press(button("Explorer ma nuit"));
  expect(screen.queryByText(/cette nuit/)).toBeNull();
  await fireEvent.press(button("Période suivante"));
  const selected = screen.getByLabelText(
    "Période 3 sur 3, Sommeil profond, 23:13 – 23:13, moins d’une minute sur 1 minute cette nuit",
  );
  expect(within(selected).getByText("< 1 min")).toBeVisible();
  expect(within(selected).getByText("sur 1 min cette nuit")).toBeVisible();
});

test("shows zero sleep, the observed night and no sleep endpoints for an all-awake night", async () => {
  const night = prepare([{ ...window, stage: "awake" }]);
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  expect(screen.getByText("Aucun sommeil enregistré")).toBeVisible();
  expect(screen.getByLabelText("0 minute de sommeil enregistré")).toBeVisible();
  expect(screen.getByLabelText("Éveil, 7 heures 52 minutes")).toBeVisible();
  expect(
    screen.getByLabelText("7 heures 52 minutes d’observation, dont 7 heures 52 minutes d’éveil"),
  ).toBeVisible();
  expect(screen.queryByText(/Endormissement|Réveil/)).toBeNull();
  await fireEvent.press(button("Explorer ma nuit"));
  expect(screen.getByText("Période 1 sur 1", { includeHiddenElements: true })).not.toBeNull();
  expect(screen.getByText("0 h 00")).toBeVisible();
  expect(button("Période 1 sur 1, 23:12 – 07:04, Éveil, 7 heures 52 minutes")).toBeSelected();
});

test.each([
  ["2026-03-29", "01:57 – 03:19", "Passage à l’heure d’été, de 2 h à 3 h."],
  ["2026-10-25", "02:57 – 02:19", "Passage à l’heure d’hiver, de 3 h à 2 h."],
] as const)("explains a 22-minute clock crossing on %s", async (date, range, change) => {
  const startMs = Date.parse(`${date}T00:57:00Z`);
  const endMs = startMs + 22 * 60_000;
  const night = prepare([{ startMs, endMs, stage: "core" }], startMs, endMs);
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  expect(screen.getByText(change)).toBeVisible();
  await fireEvent.press(button("Explorer ma nuit"));
  const selected = screen.getByLabelText(`Période 1 sur 1, Sommeil léger, ${range}, 22 minutes`);
  const row = button(`Période 1 sur 1, ${range}, Sommeil léger, 22 minutes`);
  for (const element of [selected, row]) {
    expect(within(element).getByText(range)).toBeVisible();
    expect(within(element).getByText(change)).toBeVisible();
    expect(element).toHaveAccessibilityValue({ text: change });
  }
});

test("selects repeated wall-clock intervals independently and announces the position on iOS", async () => {
  const start = Date.parse("2026-10-25T00:00:00Z");
  const halfHour = 1800000;
  const night = prepare(
    ["core", "awake", "core"].map((stage, i) => ({
      startMs: start + i * halfHour,
      endMs: start + (i + 1) * halfHour,
      stage,
    })),
    start,
    start + 3 * halfHour,
  );
  const announce = jest
    .spyOn(AccessibilityInfo, "announceForAccessibility")
    .mockClear()
    .mockImplementation(() => {});
  await render(<ReportScreen state={{ status: "ready", report: night }} />, { wrapper });
  await fireEvent.press(button("Explorer ma nuit"));
  const first = button("Période 1 sur 3, 02:00 – 02:30, Sommeil léger, 30 minutes");
  const middle = button("Période 2 sur 3, 02:30 – 02:00, Éveil, 30 minutes");
  const third = button("Période 3 sur 3, 02:00 – 02:30, Sommeil léger, 30 minutes");
  const light = "Sommeil léger, 02:00 – 02:30, 30 minutes sur 1 heure cette nuit";
  const awake = "Éveil, 02:30 – 02:00, 30 minutes";
  function checkSelection(row: ReturnType<typeof button>, detail: string, choices: number) {
    expect(screen.getByRole("button", { selected: true })).toBe(row);
    expect(screen.getByLabelText(detail)).toBeVisible();
    expect(announce).toHaveBeenCalledTimes(choices);
    const change = "Passage à l’heure d’hiver, de 3 h à 2 h.";
    if (choices)
      expect(announce).toHaveBeenLastCalledWith(row === middle ? `${detail}. ${change}` : detail);
    const card = within(screen.getByLabelText(detail));
    if (row === middle) expect(card.getByText(change)).toBeVisible();
    else expect(card.queryByText(change)).toBeNull();
  }
  checkSelection(middle, `Période 2 sur 3, ${awake}`, 0);
  expect(screen.getByText("Période 2 sur 3", { includeHiddenElements: true })).not.toBeNull();
  expect(screen.queryByText("Période 2 sur 3")).toBeNull();
  await fireEvent.press(first);
  checkSelection(first, `Période 1 sur 3, ${light}`, 1);
  await fireEvent.press(third);
  checkSelection(third, `Période 3 sur 3, ${light}`, 2);
  await fireEvent.press(button("Période précédente"));
  checkSelection(middle, `Période 2 sur 3, ${awake}`, 3);
  await tapPlot(300, 250, 96);
  checkSelection(third, `Période 3 sur 3, ${light}`, 4);
  announce.mockRestore();
});
