import { beforeEach, expect, jest, test } from "@jest/globals";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useWindowDimensions } from "react-native";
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
const report = {
  title: "Nuit du 12 au 13 décembre",
  date: "12 – 13 décembre 2026 · Paris",
  start: "23:12",
  end: "07:04",
  onset: "23:12",
  wake: "07:04",
  observed: "7 h 52",
  hours: "7",
  minutes: "28",
  phases: { light: "4 h 07", deep: "1 h 46", rem: "1 h 35", awake: "24 min" },
  ticks: [
    { label: "02:00", position: 168 / 472 },
    { label: "05:00", position: 348 / 472 },
  ],
  periods: [
    { phase: "light", range: "23:12 – 23:36", duration: "24 min", weight: 24 },
    { phase: "deep", range: "23:36 – 00:17", duration: "41 min", weight: 41 },
    { phase: "light", range: "00:17 – 00:50", duration: "33 min", weight: 33 },
    { phase: "rem", range: "00:50 – 01:01", duration: "11 min", weight: 11 },
    { phase: "awake", range: "01:01 – 01:06", duration: "5 min", weight: 5 },
    { phase: "light", range: "01:06 – 01:33", duration: "27 min", weight: 27 },
    { phase: "deep", range: "01:33 – 02:07", duration: "34 min", weight: 34 },
    { phase: "light", range: "02:07 – 02:28", duration: "21 min", weight: 21 },
    { phase: "rem", range: "02:28 – 02:46", duration: "18 min", weight: 18 },
    { phase: "awake", range: "02:46 – 02:53", duration: "7 min", weight: 7 },
    { phase: "light", range: "02:53 – 03:23", duration: "30 min", weight: 30 },
    { phase: "deep", range: "03:23 – 03:44", duration: "21 min", weight: 21 },
    { phase: "light", range: "03:44 – 04:11", duration: "27 min", weight: 27 },
    { phase: "rem", range: "04:11 – 04:36", duration: "25 min", weight: 25 },
    { phase: "awake", range: "04:36 – 04:39", duration: "3 min", weight: 3 },
    { phase: "light", range: "04:39 – 05:01", duration: "22 min", weight: 22 },
    { phase: "deep", range: "05:01 – 05:11", duration: "10 min", weight: 10 },
    { phase: "light", range: "05:11 – 05:29", duration: "18 min", weight: 18 },
    { phase: "rem", range: "05:29 – 05:48", duration: "19 min", weight: 19 },
    { phase: "awake", range: "05:48 – 05:57", duration: "9 min", weight: 9 },
    { phase: "light", range: "05:57 – 06:22", duration: "25 min", weight: 25 },
    { phase: "rem", range: "06:22 – 06:44", duration: "22 min", weight: 22 },
    { phase: "light", range: "06:44 – 07:04", duration: "20 min", weight: 20 },
  ],
} as const;

const overview = <ReportScreen state={{ status: "ready", report }} />;
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 44, bottom: 34, left: 0, right: 0 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}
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

test("shows the simulated Minuit night with all four totals and both times", async () => {
  await render(overview, { wrapper });
  expect(screen.getByRole("header", { name: "SleepReport" })).toBeVisible();
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByLabelText("7 heures 28 minutes de sommeil enregistré")).toBeVisible();
  for (const text of [
    report.title,
    report.observed,
    "Sommeil léger",
    "Sommeil profond",
    "Sommeil paradoxal",
    report.phases.light,
    report.phases.deep,
    report.phases.rem,
  ]) {
    expect(screen.getByText(text)).toBeVisible();
  }
  expect(screen.getAllByText(report.phases.awake)).toHaveLength(2);
  expect(screen.getByLabelText("Endormissement à 23:12")).toBeVisible();
  expect(screen.getByLabelText("Réveil à 07:04")).toBeVisible();
});

test("explores every period, stops at both ends and returns to the summary", async () => {
  await render(overview, { wrapper });
  await fireEvent.press(button("Explorer ma nuit"));
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByText(report.date)).toBeVisible();
  expect(screen.getByText("Période 2 sur 23")).toBeVisible();
  await fireEvent(screen.getByLabelText("Sommeil profond, 23:36 – 00:17, 41 min"), "layout", {
    nativeEvent: { layout: { y: 500 } },
  });
  for (const period of report.periods) {
    expect(screen.getByRole("button", { name: new RegExp(period.range) })).toBeVisible();
  }
  await fireEvent.press(screen.getByTestId("segment-4", { includeHiddenElements: true }));
  expect(screen.getByLabelText("Éveil, 01:01 – 01:06, 5 min")).toBeVisible();
  await fireEvent.press(button("23:36 – 00:17, Sommeil profond, 41 min"));
  const deep = button("23:36 – 00:17, Sommeil profond, 41 min");
  expect(deep).toBeSelected();
  await fireEvent.press(button("Période précédente"));
  expect(button("Période précédente")).toBeDisabled();
  expect(deep).not.toBeSelected();
  await fireEvent.press(button("Période suivante"));
  expect(deep).toBeSelected();
  await fireEvent.press(button("06:44 – 07:04, Sommeil léger, 20 min"));
  expect(screen.getByText("Période 23 sur 23")).toBeVisible();
  expect(button("Période suivante")).toBeDisabled();
  await fireEvent.press(button("Retour au résumé"));
  expect(button("Explorer ma nuit")).toBeVisible();
});

test.each([
  ["loading", "Chargement de la nuit…"],
  ["empty", "Aucune donnée pour cette nuit"],
  ["noSleep", "Aucun sommeil enregistré"],
  ["partial", "Nuit incomplète"],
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
  const bounded = {
    ...report,
    start: "23:10",
    end: "07:07",
    observed: "7 h 57",
    phases: { ...report.phases, awake: "29 min" },
    ticks: [],
    periods: [
      { phase: "awake", range: "23:10 – 23:12", duration: "2 min", weight: 2 },
      ...report.periods,
      { phase: "awake", range: "07:04 – 07:07", duration: "3 min", weight: 3 },
    ],
  } as const;
  await render(<ReportScreen state={{ status: "ready", report: bounded }} />, { wrapper });
  await fireEvent.press(button("Explorer la chronologie de 23:10 à 07:07"));
  expect(screen.getByLabelText("Endormissement à 23:12")).toBeVisible();
  expect(screen.getByLabelText("Réveil à 07:04")).toBeVisible();
  expect(screen.getByText("23:10", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByText("07:07", { includeHiddenElements: true })).toBeOnTheScreen();
});

test("resets a stale selection when the same night shrinks to one period on a narrow phone with large type", async () => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 320, height: 640, fontScale: 2, scale: 2 });
  const single = {
    ...report,
    end: "23:36",
    wake: "23:36",
    observed: "24 min",
    hours: "0",
    minutes: "24",
    phases: { light: "24 min", deep: "0 min", rem: "0 min", awake: "0 min" },
    ticks: [],
    periods: [report.periods[0]],
  } as const;
  const { rerender } = await render(overview, { wrapper });
  await fireEvent(screen.getByTestId("report"), "layout", {
    nativeEvent: { layout: { width: 320 } },
  });
  await fireEvent.press(button("Explorer ma nuit"));
  await fireEvent.press(button("06:44 – 07:04, Sommeil léger, 20 min"));
  await rerender(<ReportScreen state={{ status: "ready", report: single }} />);
  expect(screen.getByText("Période 1 sur 1")).toBeVisible();
  expect(screen.queryByText("20 min")).toBeNull();
  expect(button("Période précédente")).toBeDisabled();
  expect(button("Période suivante")).toBeDisabled();
  expect(button("23:12 – 23:36, Sommeil léger, 24 min")).toBeSelected();
});

test("labels missing time without treating it as awake", async () => {
  await render(<ReportScreen state={{ status: "partial", missing: "10 min" }} />, { wrapper });
  expect(screen.getByText("Durée sans données : 10 min")).toBeVisible();
  expect(screen.queryByText("Éveil")).toBeNull();
});
