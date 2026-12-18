import { expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import minuit from "../../../../fixtures/medical/synthetic-minuit.json";
import { summarizeNight, type Observation } from "../model/night";
import { presentNight } from "./night";
import { Timeline } from "./timeline";

const hidden = { includeHiddenElements: true };
async function layoutAxis(width: number) {
  await fireEvent(screen.getByTestId("timeline-axis", hidden), "layout", {
    nativeEvent: { layout: { width: width * PixelRatio.getFontScale() } },
  });
}
const samples = minuit.samples.map(({ start, end, stage }) => ({
  startMs: Date.parse(start),
  endMs: Date.parse(end),
  stage,
}));
function prepare(start: string, end: string, observations?: Observation[]) {
  const span = {
    startMs: Date.parse(start),
    endMs: Date.parse(end),
    timeZone: "Europe/Paris",
  } as const;
  const state = presentNight(
    span,
    summarizeNight(span, observations ?? [{ ...span, stage: "deep" }]),
  );
  if (state.status !== "ready") throw new Error("Expected a recorded night");
  return state.report;
}
const night = prepare("2026-12-12T22:12:00Z", "2026-12-13T06:04:00Z", samples);

test.each([true, false])(
  "marks midnight in period 2 on both charts (compact=%s)",
  async (compact) => {
    const choose = jest.fn();
    await render(<Timeline compact={compact} report={night} />);
    for (const detail of [false, true]) {
      if (detail)
        await screen.rerender(
          <Timeline compact={compact} report={night} selection={{ index: 0, choose }} />,
        );
      await layoutAxis(detail ? 248 : 345);
      expect(screen.getByText("Minuit", hidden)).toBeOnTheScreen();
      for (const tick of ["02:00", "05:00"]) {
        expect(screen.queryAllByText(tick, hidden)).toHaveLength(compact ? 0 : 1);
      }
      const marker = screen.getByTestId("midnight-marker", hidden);
      expect(marker).toHaveStyle({ left: `${(48 / 472) * 100}%` });
      expect(marker).toHaveProp("pointerEvents", "none");
      expect(screen.getByText("23:12", hidden)).toBeOnTheScreen();
      expect(screen.getByText("07:04", hidden)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByTestId("segment-1", hidden));
    expect(choose).toHaveBeenCalledWith(1);
  },
);

test("keeps a midnight gap selectable without a second 00:00 tick", async () => {
  const report = prepare("2026-12-12T22:00:00Z", "2026-12-13T01:00:00Z", samples.slice(0, 1));
  const choose = jest.fn();
  await render(<Timeline compact={false} report={report} selection={{ index: 2, choose }} />);
  expect(screen.getByText("Minuit", hidden)).toBeOnTheScreen();
  await layoutAxis(320);
  expect(screen.queryByText("00:00", hidden)).toBeNull();
  expect(screen.getByText("01:00", hidden)).toBeOnTheScreen();
  const gap = screen.getByTestId("segment-2", hidden);
  expect(gap).toContainElement(screen.getByTestId("gap-outline", hidden));
  await fireEvent.press(gap);
  expect(choose).toHaveBeenCalledWith(2);
});

test("retains the endpoint without an interior marker when a night ends at midnight", async () => {
  const report = prepare("2026-12-12T22:00:00Z", "2026-12-12T23:00:00Z");
  await render(<Timeline compact={false} report={report} />);
  expect(screen.getByText("00:00", hidden)).toBeOnTheScreen();
  expect(screen.queryByText("Minuit", hidden)).toBeNull();
  expect(screen.queryByTestId("midnight-marker", hidden)).toBeNull();
});

test("keeps hour marks clear of the end label as the plot narrows", async () => {
  const report = prepare("2026-12-13T00:00:00Z", "2026-12-13T03:45:00Z");
  await render(<Timeline compact={false} report={report} />);
  await layoutAxis(360);
  expect(screen.getByText("04:00", hidden)).toBeOnTheScreen();
  await layoutAxis(210);
  expect(screen.getByText("03:00", hidden)).toBeOnTheScreen();
  expect(screen.queryByText("04:00", hidden)).toBeNull();
  expect(screen.getByText("04:45", hidden)).toBeOnTheScreen();
});

test.each([
  ["2026-12-12T22:59:00Z", "2026-12-13T00:39:00Z", 1],
  ["2026-12-12T21:21:00Z", "2026-12-12T23:01:00Z", 99],
] as const)(
  "anchors the caption inside a compact plot starting at %s",
  async (start, end, percent) => {
    await render(<Timeline compact report={prepare(start, end)} />);
    expect(screen.getByTestId("midnight-marker", hidden)).toHaveStyle({ left: `${percent}%` });
    expect(screen.getByText("Minuit", hidden)).toHaveStyle({
      left: `${percent}%`,
      transform: [{ translateX: `-${percent}%` }],
    });
  },
);
