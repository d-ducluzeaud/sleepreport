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
