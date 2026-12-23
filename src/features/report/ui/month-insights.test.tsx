import { expect, jest, test } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { readHistory } from "../history-data";
import { MonthInsights } from "./month-insights";

function history(recordings: Record<string, number | null>) {
  return readHistory(
    () =>
      new Map(
        Object.entries(recordings).map(([date, seconds]) => {
          const endMs = Date.parse(date + "T06:00:00Z");
          const startMs = endMs - (seconds || 60) * 1000;
          const window = { startMs, endMs, timeZone: "Europe/Paris" } as const;
          const stage = seconds === null ? "unknown" : seconds === 0 ? "awake" : "core";
          return [
            date,
            {
              window,
              async read() {
                return [{ ...window, stage }];
              },
            },
          ];
        }),
      ),
  );
}

test("compares the prior calendar month and each half-year, counting zero sleep", async () => {
  const year = await history({
    "2026-01-03": 180,
    "2026-01-05": 180,
    "2026-06-30": 61,
    "2026-07-01": 0,
    "2026-07-04": 121,
    "2026-07-05": null,
    "2026-12-01": 120,
  });
  const onSelectDate = jest.fn();
  const props = { year, onSelectDate };
  await render(<MonthInsights {...props} monthIndex={6} />);
  expect(screen.getByText("Sommeil moyen par nuit · Écarts calculés avant arrondi")).toBeVisible();
  expect(screen.getByText("Moins d’une minute d’écart avec juin")).toBeVisible();
  expect(screen.getByText("Juillet · 1 min · 2 nuits complètes sur 31")).toBeVisible();
  expect(screen.getByText("Juin · 1 min · 1 nuit complète sur 30")).toBeVisible();
  expect(screen.getByText("2 min de plus le week-end")).toBeVisible();
  expect(screen.getByText(/1 nuit le week-end et 1 en semaine/)).toBeVisible();
  expect(screen.getByText(/De juillet à décembre, 1 min de plus le week-end/)).toBeVisible();
  expect(screen.getByText(/1 nuit le week-end et 2 en semaine/)).toBeVisible();
  expect(screen.getByText("2 min d’écart")).toBeVisible();
  expect(screen.getByText(/heures de réveil.*moments d’éveil/)).toBeVisible();
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Sélectionner la nuit la plus courte, 1er juillet 2026, 0 minute",
    }),
  );
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Sélectionner la nuit la plus longue, 4 juillet 2026, 2 minutes",
    }),
  );
  expect(onSelectDate.mock.calls).toEqual([["2026-07-01"], ["2026-07-04"]]);

  await screen.rerender(<MonthInsights {...props} monthIndex={0} />);
  expect(screen.queryByText(/décembre/i)).toBeNull();
  expect(screen.getByText("Même moyenne en semaine et le week-end")).toBeVisible();
  expect(screen.getByText(/De janvier à juin/)).toBeVisible();
  expect(screen.queryByText("Deux nuits à explorer")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
  await screen.rerender(<MonthInsights {...props} monthIndex={1} />);
  expect(screen.queryByText("Repères du mois")).toBeNull();
});

test("explains rounding when only the shortest and longest nights can be compared", async () => {
  const year = await history({ "2026-07-01": 0, "2026-07-02": 90 });
  await render(<MonthInsights year={year} monthIndex={6} onSelectDate={jest.fn()} />);
  expect(screen.getByText(/1er juillet 2026 · 0 min/)).toBeVisible();
  expect(screen.getByText(/2 juillet 2026 · 1 min/)).toBeVisible();
  expect(screen.getByText("2 min d’écart")).toBeVisible();
  expect(screen.getByText("Sommeil moyen par nuit · Écarts calculés avant arrondi")).toBeVisible();
});

test("keeps sub-minute, equal and missing averages distinct and rounds the raw difference", async () => {
  const year = await history({
    "2026-02-01": 61,
    "2026-03-01": 61,
    "2026-04-04": 60,
    "2026-04-06": 150,
    "2026-05-01": 0,
    "2026-05-02": 59,
    "2026-06-01": null,
    "2026-07-01": 180,
  });
  const props = { year, onSelectDate: jest.fn() };
  await render(<MonthInsights {...props} monthIndex={2} />);
  expect(screen.getByText("Même moyenne qu’en février")).toBeVisible();
  expect(screen.queryByText("Semaine et week-end")).toBeNull();
  await screen.rerender(<MonthInsights {...props} monthIndex={3} />);
  expect(screen.getByText("2 min de moins le week-end")).toBeVisible();
  await screen.rerender(<MonthInsights {...props} monthIndex={4} />);
  expect(screen.getByText("1 min de moins en moyenne qu’en avril")).toBeVisible();
  expect(screen.getByText("Moins d’une minute d’écart entre semaine et week-end")).toBeVisible();
  expect(screen.getByText("Moins d’une minute d’écart")).toBeVisible();
  expect(screen.getByRole("button", { name: /2 mai 2026, moins d’une minute/ })).toBeVisible();
  await screen.rerender(<MonthInsights {...props} monthIndex={5} />);
  expect(screen.queryByText("Repères du mois")).toBeNull();
  await screen.rerender(<MonthInsights {...props} monthIndex={6} />);
  expect(screen.getByText("Sommeil moyen par nuit")).toBeVisible();
  expect(screen.queryByText(/juin/)).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
