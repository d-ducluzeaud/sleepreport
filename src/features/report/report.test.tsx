import { expect, jest, test } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { Report, type NightSource } from "./report";
import type { Observation } from "./model/night";

const window = {
  startMs: Date.parse("2026-03-29T00:30:00Z"),
  endMs: Date.parse("2026-03-29T01:30:00Z"),
  timeZone: "Europe/Paris",
} as const;
const samples = [{ ...window, stage: "core" }];
const ready: NightSource = { window, read: async () => samples };
function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 44, bottom: 34, left: 0, right: 0 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}

test("clears the previous detail immediately and retries a failed read without disclosing the cause", async () => {
  const first = Promise.withResolvers<readonly Observation[]>();
  const second = Promise.withResolvers<readonly Observation[]>();
  const read = jest
    .fn<NightSource["read"]>()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const { rerender } = await render(<Report source={ready} />, { wrapper });
  await fireEvent.press(screen.getByRole("button", { name: "Explorer ma nuit" }));
  expect(
    screen.getByLabelText("Période 1 sur 1, Sommeil léger, 01:30 – 03:30, 1 heure"),
  ).toBeVisible();
  await rerender(<Report source={{ window, read }} />);
  expect(read).toHaveBeenCalledWith(window);
  expect(screen.getByText("Chargement de la nuit…")).toBeVisible();
  expect(screen.queryByText(/01:30|03:30|1 h 00/)).toBeNull();
  await act(() => first.reject(new Error("synthetic-secret")));
  expect(screen.getByText("Impossible de charger la nuit")).toBeVisible();
  expect(screen.queryByText(/synthetic-secret|1 h 00/)).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Réessayer" }));
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("Chargement de la nuit…")).toBeVisible();
  expect(read).toHaveBeenCalledTimes(2);
  await act(() => second.resolve(samples));
  expect(screen.getByText("Sommeil enregistré")).toBeVisible();
  expect(screen.getByLabelText("Sommeil léger, 1 heure")).toBeVisible();
});

test.each(["resolve", "reject"] as const)(
  "ignores late %s after changing the source",
  async (outcome) => {
    const pending = Promise.withResolvers<readonly Observation[]>();
    const { rerender } = await render(<Report source={{ window, read: () => pending.promise }} />, {
      wrapper,
    });
    await rerender(<Report source={ready} />);
    expect(screen.getByText("Sommeil enregistré")).toBeVisible();
    await act(() => {
      if (outcome === "resolve") pending.resolve([]);
      else pending.reject(new Error("synthetic-secret"));
    });
    expect(screen.getByLabelText("Sommeil léger, 1 heure")).toBeVisible();
    expect(screen.queryByText("Aucune donnée pour cette nuit")).toBeNull();
    expect(screen.queryByText("Impossible de charger la nuit")).toBeNull();
  },
);

test("returning to a source while another read is pending starts a fresh load", async () => {
  const pending = Promise.withResolvers<readonly Observation[]>();
  const read = jest
    .fn<NightSource["read"]>()
    .mockResolvedValueOnce(samples)
    .mockReturnValueOnce(pending.promise);
  const source = { window, read };
  const { rerender } = await render(<Report source={source} />, { wrapper });
  expect(screen.getByText("Sommeil enregistré")).toBeVisible();
  await rerender(<Report source={{ window, read: () => new Promise(() => {}) }} />);
  await rerender(<Report source={source} />);
  expect(screen.getByText("Chargement de la nuit…")).toBeVisible();
  expect(screen.queryByText("Sommeil enregistré")).toBeNull();
  await act(() => pending.resolve([]));
  expect(screen.getByText("Aucune donnée pour cette nuit")).toBeVisible();
});

test("conflicting samples cannot show a total or an exploration action", async () => {
  await render(
    <Report source={{ window, read: async () => [...samples, { ...window, stage: "awake" }] }} />,
    { wrapper },
  );
  expect(screen.getByText("Données incohérentes")).toBeVisible();
  expect(screen.queryByText("Sommeil enregistré")).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});

function expectIncompleteSummary() {
  expect(screen.getByText("Nuit incomplète")).toBeVisible();
  expect(screen.queryByText("Sommeil enregistré")).toBeNull();
  expect(screen.queryByLabelText(/de sommeil enregistré/)).toBeNull();
  expect(screen.queryByText("Nuit observée")).toBeNull();
  expect(screen.queryByLabelText(/Endormissement à|Réveil à/)).toBeNull();
}

test.each([
  {
    date: "2026-03-29",
    night: window,
    completeLight: "1 heure",
    remainingLight: "40 minutes",
    firstLight: "01:30 – 01:45, 15 minutes",
    gapRange: "01:55 – 03:05",
  },
  {
    date: "2026-10-25",
    night: {
      startMs: Date.parse("2026-10-24T23:30:00Z"),
      endMs: Date.parse("2026-10-25T02:30:00Z"),
      timeZone: "Europe/Paris",
    },
    completeLight: "3 heures",
    remainingLight: "2 heures 40 minutes",
    firstLight: "01:30 – 02:45, 1 heure 15 minutes",
    gapRange: "02:55 – 02:05",
  },
] as const)(
  "reports elapsed sleep and a ten-minute gap across the Paris clock change on $date",
  async ({ date, night, completeLight, remainingLight, firstLight, gapRange }) => {
    const complete: NightSource = {
      window: night,
      read: async () => [{ ...night, stage: "core" }],
    };
    const { rerender } = await render(<Report source={complete} />, { wrapper });
    expect(screen.getByLabelText(`Sommeil léger, ${completeLight}`)).toBeVisible();
    expect(screen.getByLabelText(`${completeLight} de sommeil enregistré`)).toBeVisible();
    expect(screen.getByLabelText("Endormissement à 01:30")).toBeVisible();
    expect(screen.getByLabelText("Réveil à 03:30")).toBeVisible();

    const awakeStart = Date.parse(`${date}T00:45:00Z`);
    const gapStart = Date.parse(`${date}T00:55:00Z`);
    const gapEnd = Date.parse(`${date}T01:05:00Z`);
    const incomplete: NightSource = {
      window: night,
      read: async ({ startMs, endMs }) => [
        { startMs, endMs: awakeStart, stage: "core" },
        { startMs: awakeStart, endMs: gapStart, stage: "awake" },
        { startMs: gapEnd, endMs, stage: "core" },
      ],
    };
    await rerender(<Report source={incomplete} />);
    expectIncompleteSummary();
    expect(screen.getByLabelText(`Sommeil léger, ${remainingLight}`)).toBeVisible();
    expect(screen.getByLabelText("Éveil, 10 minutes")).toBeVisible();
    expect(screen.getByLabelText("Durée sans données, 10 minutes")).toBeVisible();
    expect(screen.queryByLabelText(/Phase inconnue/)).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Explorer ma nuit" }));
    await fireEvent.press(screen.getByRole("button", { name: "Période précédente" }));
    expect(screen.getByLabelText(`Période 1 sur 4, Sommeil léger, ${firstLight}`)).toBeVisible();
    expect(screen.queryByText(/cette nuit/)).toBeNull();
    const gap = screen.getByRole("button", {
      name: `Période 3 sur 4, ${gapRange}, Sans données, 10 minutes`,
    });
    expect(gap).not.toBeSelected();
    await fireEvent.press(gap);
    expect(gap).toBeSelected();
    expect(
      screen.getByLabelText(`Période 3 sur 4, Sans données, ${gapRange}, 10 minutes`),
    ).toBeVisible();
  },
);

test("a fully unclassified night remains explorable until an empty read replaces it", async () => {
  const unknown: NightSource = {
    window,
    read: async () => [{ ...window, stage: "unclassified" }],
  };
  const { rerender } = await render(<Report source={unknown} />, { wrapper });
  expectIncompleteSummary();
  expect(screen.getByLabelText("Phase inconnue, 1 heure")).toBeVisible();
  expect(screen.queryByLabelText(/Durée sans données|Éveil,|Sommeil léger,/)).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Explorer ma nuit" }));
  expect(
    screen.getByLabelText("Période 1 sur 1, Phase inconnue, 01:30 – 03:30, 1 heure"),
  ).toBeVisible();

  await rerender(<Report source={{ window, read: async () => [] }} />);
  expect(screen.getByText("Aucune donnée pour cette nuit")).toBeVisible();
  expect(screen.queryByText("Nuit incomplète")).toBeNull();
  expect(screen.queryByLabelText(/Phase inconnue/)).toBeNull();
  expect(screen.queryByRole("button")).toBeNull();
});
