import { expect, jest, test } from "@jest/globals";
import { act } from "react";
import { createRoot } from "test-renderer";
import { summarizeNight } from "../model/night";
import { presentNight } from "./night";
import { ReportScreen } from "./report-screen";

jest.mock("react-native", () => ({
  ...jest.requireActual<object>("react-native-web"),
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 2 }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

test.each([
  ["2026-03-29", "01:57 – 03:19", "Passage à l’heure d’été, de 2 h à 3 h."],
  ["2026-10-25", "02:57 – 02:19", "Passage à l’heure d’hiver, de 3 h à 2 h."],
  ["2026-12-13", "01:57 – 02:19", ""],
] as const)("web names the period and its selected detail on %s", async (date, range, change) => {
  const startMs = Date.parse(`${date}T00:57:00Z`);
  const endMs = startMs + 22 * 60_000;
  const window = { startMs, endMs, timeZone: "Europe/Paris" } as const;
  const state = presentNight(window, summarizeNight(window, [{ startMs, endMs, stage: "core" }]));
  if (state.status !== "ready") throw new Error("Expected a recorded night");
  const root = createRoot({ createRefValue: () => new EventTarget() });
  try {
    await act(async () => root.render(<ReportScreen state={state} />));
    const [explore] = root.container.queryAll(
      (node) => node.type === "button" && node.props["aria-label"] === "Explorer ma nuit",
    );
    const props:
      | { onClick?: (event: Pick<MouseEvent, "altKey" | "stopPropagation">) => void }
      | undefined = explore?.props;
    const click = props?.onClick;
    if (typeof click !== "function") throw new Error("Missing explore button");
    await act(async () => {
      click({ altKey: false, stopPropagation: jest.fn() });
    });
    const suffix = change ? `. ${change}` : "";
    const [row] = root.container.queryAll(
      (node) => node.type === "button" && node.props["aria-pressed"] === true,
    );
    const [detail] = root.container.queryAll((node) => node.props["aria-live"] === "polite");
    expect([row?.props["aria-label"], detail?.props["aria-label"]]).toEqual([
      `Période 1 sur 1, ${range}, Sommeil léger, 22 minutes${suffix}`,
      `Période 1 sur 1, Sommeil léger, ${range}, 22 minutes${suffix}`,
    ]);
  } finally {
    await act(async () => root.unmount());
  }
});
