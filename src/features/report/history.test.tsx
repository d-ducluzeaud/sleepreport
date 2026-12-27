import { expect, jest, test } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { History } from "./history";
import { readHistory, type NightSource } from "./history-data";

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 44, bottom: 34, left: 0, right: 0 }}>
      {children}
    </SafeAreaInsetsContext.Provider>
  );
}

const window = {
  startMs: Date.parse("2026-12-12T22:00Z"),
  endMs: Date.parse("2026-12-13T06:00Z"),
  timeZone: "Europe/Paris",
} as const;

const pending = () => Promise.withResolvers<Awaited<ReturnType<NightSource["read"]>>>();
function year(read: NightSource["read"]) {
  return () => new Map([["2026-12-13", { window, read }]]);
}
const close = jest.fn<() => void>();
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));

test("an entirely awake night counts and an incomplete year discloses no invented values", async () => {
  const ready = year(async () => [{ ...window, stage: "awake" }]);
  const { rerender } = await render(<History year={ready} onClose={close} />, { wrapper });
  expect(screen.getByText("1 nuit complète sur 31")).toBeVisible();
  await press("1 mois");
  expect(screen.getByLabelText("0 h 00 de sommeil moyen par nuit")).toBeVisible();
  const unknown = year(async () => [{ ...window, stage: "other" }]);
  await rerender(<History year={unknown} onClose={close} />);
  expect(screen.getByText("Aucune nuit complète")).toBeVisible();
  expect(screen.getByText("8 h 00 de phase inconnue")).toBeVisible();
  expect(screen.queryByText("Sommeil moyen par nuit")).toBeNull();
  const conflict = year(async () => [
    { ...window, stage: "core" },
    { ...window, stage: "deep" },
  ]);
  await rerender(<History year={conflict} onClose={close} />);
  expect(
    screen.getByRole("button", { name: /13 décembre 2026, Données incohérentes/ }),
  ).toBeVisible();
  expect(screen.queryByRole("button", { name: "Explorer ma nuit" })).toBeNull();
});

test("clears old readings on every request, ignores a late failure and retries privately", async () => {
  const old = pending();
  const next = pending();
  const retry = pending();
  const read = jest
    .fn<NightSource["read"]>()
    .mockResolvedValueOnce([{ ...window, stage: "core" }])
    .mockReturnValueOnce(next.promise)
    .mockReturnValueOnce(retry.promise);
  const ready = year(read);
  const { rerender } = await render(<History year={ready} onClose={close} />, { wrapper });
  expect(screen.getByText("1 nuit complète sur 31")).toBeVisible();
  await rerender(<History year={year(() => old.promise)} onClose={close} />);
  expect(screen.getByText("Chargement des tendances…")).toBeVisible();
  await rerender(<History year={ready} onClose={close} />);
  expect(screen.queryByText("1 nuit complète sur 31")).toBeNull();
  await act(() => old.reject(new Error("synthetic")));
  expect(screen.getByText("Chargement des tendances…")).toBeVisible();
  await act(() => next.reject(new Error("synthetic")));
  expect(screen.getByText("Impossible de charger les tendances")).toBeVisible();
  expect(screen.queryByText(/synthetic/)).toBeNull();
  await press("Réessayer");
  expect(screen.getByText("Chargement des tendances…")).toBeVisible();
  await act(() => retry.resolve([]));
  expect(screen.getByText("Aucune donnée pour cette nuit")).toBeVisible();
});

test.each([
  [29, "moins d’une minute", "< 1 min"],
  [90, "1 minute", "1 min"],
] as const)(
  "the calendar, chart and report agree for %i seconds",
  async (seconds, speech, text) => {
    const change = window.startMs + seconds * 1000;
    const source = year(async () => [
      { ...window, endMs: change, stage: "core" },
      { ...window, startMs: change, stage: "awake" },
    ]);
    await render(<History year={source} onClose={close} />, { wrapper });
    expect(
      screen.getByRole("button", {
        name: "dimanche 13 décembre 2026, " + speech + " de sommeil enregistré",
      }),
    ).toBeVisible();
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    await press("1 mois");
    await press("Liste");
    expect(screen.getByRole("button", { name: "13 décembre 2026, " + speech })).toBeVisible();
    await press("Explorer ma nuit");
    expect(
      screen.getByLabelText(new RegExp("^" + speech + " de sommeil enregistré$", "i")),
    ).toBeVisible();
  },
);

test.each([
  [29, "moins d’une minute", "moins d’une minute"],
  [90, "0 h 02", "2 minutes"],
  [3599, "1 h 00", "1 heure"],
] as const)(
  "the same %i-second average is shown at both scales within its range",
  async (seconds, average, label) => {
    const change = window.startMs + seconds * 1000;
    const source = year(async () => [
      { ...window, endMs: change, stage: "core" },
      { ...window, startMs: change, stage: "awake" },
    ]);
    await render(<History year={source} onClose={close} />, { wrapper });
    for (const mode of ["1 mois", "6 mois"]) {
      await press(mode);
      expect(screen.getByLabelText(average + " de sommeil moyen par nuit")).toBeVisible();
    }
    expect(
      screen.getByRole("button", {
        name: `Décembre 2026, 1 nuit complète sur 31, minimum ${label}, moyenne ${label}, maximum ${label}`,
      }),
    ).toBeVisible();
  },
);

test("all 14 periods share one Paris date check per night after the pre-read check", async () => {
  const dates = jest.spyOn(Intl.DateTimeFormat.prototype, "formatToParts");
  try {
    const source = year(async () => {
      expect(dates).toHaveBeenCalledTimes(1);
      dates.mockClear();
      return [{ ...window, stage: "core" }];
    });
    const history = await readHistory(source);
    expect(history.months).toHaveLength(12);
    expect(history.semesters).toHaveLength(2);
    expect(dates).toHaveBeenCalledTimes(1);
  } finally {
    dates.mockRestore();
  }
});

test("overlapping and subsequent loads keep different readings for the same date", async () => {
  const late = pending();
  const read = jest
    .fn<NightSource["read"]>()
    .mockReturnValueOnce(late.promise)
    .mockResolvedValueOnce([{ ...window, stage: "awake" }])
    .mockResolvedValueOnce([]);
  const source = year(read);
  const first = readHistory(source);
  const awake = await readHistory(source);
  late.resolve([{ ...window, stage: "core" }]);
  const asleep = await first;
  const empty = await readHistory(source);

  for (const [history, expected] of [
    [asleep, { count: 1, mean: 480 }],
    [awake, { count: 1, mean: 0 }],
    [empty, { count: 0 }],
  ] as const) {
    expect(history.months[11]).toMatchObject(expected);
    expect(history.semesters[1]).toMatchObject(expected);
  }
});

test("a link with the wrong wake date cannot open an unrelated night", async () => {
  const read: NightSource["read"] = async () => [{ ...window, stage: "core" }];
  const mismatched = () => new Map([["2026-12-14", { window, read }]]);
  await render(<History year={mismatched} onClose={close} />, { wrapper });
  expect(screen.getByText("Impossible de charger les tendances")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Explorer ma nuit" })).toBeNull();
});

test.each(["2026-03-29", "synthetic-marker", undefined])(
  "a later invalid key (%s) rejects the whole history before any source is read",
  async (date) => {
    const read = jest.fn<NightSource["read"]>().mockResolvedValue([]);
    const sources = year(read)();
    const spring = {
      ...window,
      startMs: Date.parse("2026-03-29T21:00Z"),
      endMs: Date.parse("2026-03-29T22:00Z"),
    };
    const key = { date: "" };
    Reflect.set(key, "date", date);
    sources.set(key.date, { window: spring, read });
    await expect(readHistory(() => sources)).rejects.toMatchObject({
      name: "RangeError",
      message: "Observation key does not match the Paris date",
    });
    expect(read).not.toHaveBeenCalled();
  },
);

test("a late one-millisecond overlap rejects the entire history before any read", async () => {
  const read = jest.fn<NightSource["read"]>().mockResolvedValue([]);
  const earlier = {
    ...window,
    startMs: Date.parse("2026-12-11T22:00Z"),
    endMs: Date.parse("2026-12-12T06:00Z"),
  };
  const later = { ...window, startMs: window.endMs - 1, endMs: Date.parse("2026-12-13T23:00Z") };
  const sources = new Map([
    ["2026-12-12", { window: earlier, read }],
    ["2026-12-14", { window: later, read }],
    ["2026-12-13", { window, read }],
  ]);
  await expect(readHistory(() => sources)).rejects.toMatchObject({
    name: "RangeError",
    message: "Invalid or overlapping observation window",
  });
  expect(read).not.toHaveBeenCalled();
});

test("touching windows are read in source order even when supplied latest first", async () => {
  const read = jest.fn<NightSource["read"]>().mockResolvedValue([]);
  const later = { ...window, startMs: window.endMs, endMs: Date.parse("2026-12-13T23:00Z") };
  const sources = new Map([
    ["2026-12-14", { window: later, read }],
    ["2026-12-13", { window, read }],
  ]);
  const history = await readHistory(() => sources);
  expect(read.mock.calls).toEqual([[later], [window]]);
  expect([...history.entries.keys()]).toEqual(["2026-12-14", "2026-12-13"]);
});
