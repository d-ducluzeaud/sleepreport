import { expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type * as React from "react";
import type * as Renderer from "test-renderer";
import { MonthChart, SemesterChart } from "./trend-chart";

const days = [
  { date: "2026-12-01", status: "complete", minutes: 448 },
  { date: "2026-12-02", status: "complete", minutes: 420 },
  { date: "2026-12-03", status: "incomplete", minutes: 666 },
  { date: "2026-12-04", status: "complete", minutes: 0 },
  { date: "2026-12-05", status: "empty" },
  { date: "2026-12-06", status: "absent" },
  { date: "2026-12-07", status: "conflict", minutes: 777 },
] as const;
const months = [
  { month: "2028-01", count: 29, min: 386, mean: 452, max: 523 },
  { month: "2028-02", count: 28, min: 404, mean: 452, max: 491 },
  { month: "2028-03", count: 1, min: 0, mean: 0, max: 0 },
  { month: "2028-04", count: 0, min: 0, mean: 777, max: 777 },
  { month: "2028-05", count: 1 },
  { month: "2028-06", count: 0 },
];
const hidden = { includeHiddenElements: true };
const select = (name: string | RegExp) => screen.getByRole("button", { name });

test("breaks the line at gaps and keeps a fully awake night at zero", async () => {
  const onListChange = jest.fn();
  const onSelectDate = jest.fn();
  const props = { days, onSelectDate, onListChange, selectedDate: "2026-12-03", list: false };
  await render(<MonthChart {...props} />);
  expect(screen.getByText("Sommeil par nuit")).toBeOnTheScreen();
  const plot = screen.getByTestId("month-plot", hidden);
  await fireEvent(plot, "layout", { nativeEvent: { layout: { width: 300 } } });
  expect(screen.getAllByTestId(/^point-/, hidden)).toHaveLength(3);
  expect(screen.getAllByTestId(/^line-/, hidden)).toHaveLength(1);
  expect(screen.getByTestId("line-2026-12-02", hidden)).toBeOnTheScreen();
  expect(screen.getByText("0 h", hidden)).toBeOnTheScreen();
  expect(screen.getByTestId("point-2026-12-04", hidden)).toHaveStyle({ bottom: 0 });
  expect(screen.getByTestId("selected-day", hidden)).toHaveStyle({ left: 100 });
  await fireEvent.press(plot, { nativeEvent: { locationX: 152 } });
  expect(onSelectDate).toHaveBeenCalledWith("2026-12-04");
  await fireEvent.press(select("Liste"));
  expect(onListChange).toHaveBeenCalledWith(true);
  await screen.rerender(<MonthChart {...props} selectedDate="2026-12-04" />);
  expect(screen.getByTestId("selected-day", hidden)).toHaveStyle({ left: 150 });
});

test("selects the nearest day on web clicks and ignores keyboard or invalid presses", async () => {
  const onSelectDate = jest.fn();
  await render(
    <MonthChart
      days={days}
      selectedDate="2026-12-03"
      list={false}
      onSelectDate={onSelectDate}
      onListChange={jest.fn()}
    />,
  );
  const plot = screen.getByTestId("month-plot", hidden);
  await fireEvent(plot, "press", { nativeEvent: { offsetX: 0, detail: 1 } });
  await fireEvent(plot, "layout", { nativeEvent: { layout: { width: 300 } } });
  await fireEvent(plot, "press", { nativeEvent: { offsetX: 0, detail: 0 } });
  await fireEvent(plot, "press", { nativeEvent: { offsetX: NaN, detail: 1 } });
  await fireEvent(plot, "press", { nativeEvent: { key: "Enter" } });
  expect(onSelectDate).not.toHaveBeenCalled();

  await fireEvent(plot, "press", { nativeEvent: { offsetX: 198, detail: 1 } });
  await fireEvent(plot, "press", { nativeEvent: { offsetX: 0, detail: 1 } });
  expect(onSelectDate.mock.calls).toEqual([["2026-12-05"], ["2026-12-01"]]);
});

test("offers selected, exact day buttons including gaps without leaking partial totals", async () => {
  const onSelectDate = jest.fn();
  const onListChange = jest.fn();
  await render(
    <MonthChart
      days={days}
      selectedDate="2026-12-03"
      list
      onSelectDate={onSelectDate}
      onListChange={onListChange}
    />,
  );
  expect(select("1er décembre 2026, 7 heures 28 minutes")).toBeOnTheScreen();
  expect(screen.getByText("7 h 28")).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "3 décembre 2026, Nuit incomplète", selected: true }),
  ).toBeOnTheScreen();
  expect(select("4 décembre 2026, 0 minute")).toBeOnTheScreen();
  expect(select("5 décembre 2026, Sans données")).toBeOnTheScreen();
  expect(select("6 décembre 2026, Sans données")).toBeOnTheScreen();
  await fireEvent.press(select("7 décembre 2026, Données incohérentes"));
  expect(onSelectDate).toHaveBeenCalledWith("2026-12-07");
  await fireEvent.press(select("Graphique"));
  expect(onListChange).toHaveBeenCalledWith(false);
});

test("replaces an empty plot with selectable dates and no numeric scale", async () => {
  await render(
    <MonthChart
      days={days.slice(4)}
      selectedDate="2026-12-05"
      list={false}
      onSelectDate={jest.fn()}
      onListChange={jest.fn()}
    />,
  );
  expect(select("5 décembre 2026, Sans données")).toBeOnTheScreen();
  expect(screen.queryByTestId("month-plot", hidden)).toBeNull();
  expect(screen.queryByText("0 h", hidden)).toBeNull();
});

test("compares ranges on one axis, keeping equal means aligned and empty months openable", async () => {
  const onSelectMonth = jest.fn();
  const onListChange = jest.fn();
  await render(
    <SemesterChart
      months={months}
      list={false}
      onSelectMonth={onSelectMonth}
      onListChange={onListChange}
    />,
  );
  expect(screen.getByText("Mois par mois")).toBeOnTheScreen();
  expect(screen.getByText("28 sur 29")).toBeOnTheScreen();
  expect(screen.getAllByText("7 h 32")).toHaveLength(2);
  expect(screen.getByText("0 min")).toBeOnTheScreen();
  expect(screen.getByText("0 h", hidden)).toBeOnTheScreen();
  expect(screen.getAllByTestId(/^range-/, hidden)).toHaveLength(3);
  expect(screen.getByTestId("mean-2028-03", hidden)).toHaveStyle({ left: "0%" });
  for (const month of ["2028-01", "2028-02"]) {
    expect(screen.getByTestId("mean-" + month, hidden)).toHaveStyle({
      left: `${(452 / 540) * 100}%`,
    });
  }
  await fireEvent.press(
    select(
      /Janvier 2028.*minimum 6 heures 26 minutes.*moyenne 7 heures 32 minutes.*maximum 8 heures 43 minutes/,
    ),
  );
  expect(onSelectMonth).toHaveBeenCalledWith("2028-01");
  await fireEvent.press(select(/Avril 2028.*Aucune nuit complète/));
  expect(onSelectMonth).toHaveBeenCalledWith("2028-04");
  expect(select(/Mai 2028.*Durées indisponibles/)).toBeOnTheScreen();
  await fireEvent.press(select("Liste"));
  expect(onListChange).toHaveBeenCalledWith(true);
});

test("lists the exact minimum, mean and maximum with one action per month", async () => {
  const onSelectMonth = jest.fn();
  const onListChange = jest.fn();
  await render(
    <SemesterChart
      months={months}
      list
      onSelectMonth={onSelectMonth}
      onListChange={onListChange}
    />,
  );
  expect(screen.getByText("Minimum 6 h 44")).toBeOnTheScreen();
  expect(screen.getAllByText("Moyenne 7 h 32")).toHaveLength(2);
  expect(screen.getByText("Maximum 8 h 11")).toBeOnTheScreen();
  expect(screen.getByText("Minimum 0 min")).toBeOnTheScreen();
  expect(screen.queryByText(/12 h 57/)).toBeNull();
  expect(screen.queryByTestId(/^range-/, hidden)).toBeNull();
  await fireEvent.press(select(/Février 2028/));
  expect(onSelectMonth).toHaveBeenCalledWith("2028-02");
  await fireEvent.press(select("Graphique"));
  expect(onListChange).toHaveBeenCalledWith(false);
});

test.each([
  { seconds: 0, text: "0 min", spoken: "0 minute" },
  { seconds: 59, text: "< 1 min", spoken: "moins d’une minute" },
  { seconds: 89, text: "1 min", spoken: "1 minute" },
  { seconds: 90, text: "2 min", spoken: "2 minutes" },
])(
  "aligns a single $seconds-second reading with both limits in the semester",
  async ({ seconds, text, spoken }) => {
    const minutes = seconds / 60;
    const props = {
      months: [{ month: "2026-12", count: 1, min: minutes, mean: minutes, max: minutes }],
      onListChange: jest.fn(),
      onSelectMonth: jest.fn(),
    };
    await render(<SemesterChart {...props} list={false} />);
    const position = minutes / 180;
    expect(screen.getByTestId("mean-2026-12", hidden)).toHaveStyle({ left: `${position * 100}%` });
    expect(screen.getByTestId("range-2026-12", hidden)).toHaveStyle({
      left: `${position * 100}%`,
      right: `${(1 - position) * 100}%`,
    });
    expect(screen.getByText(text)).toBeOnTheScreen();
    const label = `Décembre 2026, 1 nuit complète sur 31, minimum ${spoken}, moyenne ${spoken}, maximum ${spoken}`;
    expect(select(label)).toBeOnTheScreen();
    await screen.rerender(<SemesterChart {...props} list />);
    expect(select(label)).toBeOnTheScreen();
    for (const title of ["Minimum", "Moyenne", "Maximum"]) {
      expect(screen.getByText(`${title} ${text}`)).toBeOnTheScreen();
    }
  },
);

test("removes all stale extremes on a semester without complete nights", async () => {
  const props = { list: false, onSelectMonth: jest.fn(), onListChange: jest.fn() };
  await render(<SemesterChart {...props} months={months} />);
  await screen.rerender(<SemesterChart {...props} months={months.slice(-1)} />);
  expect(select(/Juin 2028.*Aucune nuit complète/)).toBeOnTheScreen();
  expect(screen.queryByText(/maximum|moyenne|7 h 32/i, hidden)).toBeNull();
  expect(screen.queryByTestId(/^range-/, hidden)).toBeNull();
});

test("keeps the selected tick readable on a narrow 31-day plot", async () => {
  const full = Array.from(
    { length: 31 },
    (_, i) =>
      ({
        date: `2026-12-${String(i + 1).padStart(2, "0")}`,
        status: "complete",
        minutes: 448,
      }) as const,
  );
  const onSelectDate = jest.fn();
  await render(
    <MonthChart
      days={full}
      selectedDate="2026-12-30"
      list={false}
      onListChange={jest.fn()}
      onSelectDate={onSelectDate}
    />,
  );
  const plot = screen.getByTestId("month-plot", hidden);
  await fireEvent(plot, "layout", { nativeEvent: { layout: { width: 150 } } });
  expect(screen.getByText("30", hidden)).toBeOnTheScreen();
  expect(screen.queryByText("31", hidden)).toBeNull();
  expect(screen.getByText("7 h", hidden)).toBeOnTheScreen();
  await fireEvent.press(plot, { nativeEvent: { locationX: 150 } });
  expect(onSelectDate).toHaveBeenCalledWith("2026-12-31");
});

test("stacks the semester ranges under their months and spaces out ticks when narrow", async () => {
  await render(
    <SemesterChart
      months={months.slice(0, 2)}
      list={false}
      onSelectMonth={jest.fn()}
      onListChange={jest.fn()}
    />,
  );
  await fireEvent(screen.getByTestId("semester"), "layout", {
    nativeEvent: { layout: { width: 125 } },
  });
  expect(screen.getByText("6 h", hidden)).toBeOnTheScreen();
  expect(screen.getByText("9 h", hidden)).toBeOnTheScreen();
  expect(screen.queryByText("7 h", hidden)).toBeNull();
  expect(screen.getByTestId("range-2028-01", hidden)).toHaveStyle({
    left: `${(26 / 180) * 100}%`,
    right: `${(1 - 163 / 180) * 100}%`,
  });
  expect(select(/Janvier 2028/)).toHaveStyle({ flexDirection: "column" });
});

test("web skips the pointer plot and exposes the selected date in the list", async () => {
  // Render the web host elements without changing the native renderer used above.
  await jest.isolateModulesAsync(async () => {
    jest.doMock("react-native", () => ({
      ...jest.requireActual<object>("react-native-web"),
      useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 2 }),
    }));
    const { MonthChart: WebChart } = jest.requireActual<{ MonthChart: typeof MonthChart }>(
      "./trend-chart",
    );
    const { createRoot } = jest.requireActual<typeof Renderer>("test-renderer");
    const { act } = jest.requireActual<typeof React>("react");
    const root = createRoot({ createRefValue: () => new EventTarget() });
    const props = {
      days,
      selectedDate: "2026-12-03",
      onSelectDate: jest.fn(),
      onListChange: jest.fn(),
    };
    try {
      await act(async () => root.render(<WebChart {...props} list={false} />));
      const [plot] = root.container.queryAll((node) => node.props["data-testid"] === "month-plot");
      expect(plot?.props["tabIndex"]).toBe(-1);
      expect(plot?.parent?.props["aria-hidden"]).toBe(true);

      await act(async () => root.render(<WebChart {...props} list />));
      const pressed = (label: string): unknown =>
        root.container.queryAll(
          (node) => node.type === "button" && node.props["aria-label"] === label,
        )[0]?.props["aria-pressed"];
      expect(pressed("3 décembre 2026, Nuit incomplète")).toBe(true);
      expect(pressed("4 décembre 2026, 0 minute")).toBe(false);

      await act(async () => root.render(<WebChart {...props} list selectedDate="2026-12-04" />));
      expect(pressed("3 décembre 2026, Nuit incomplète")).toBe(false);
      expect(pressed("4 décembre 2026, 0 minute")).toBe(true);
    } finally {
      jest.dontMock("react-native");
      await act(async () => root.unmount());
    }
  });
});
