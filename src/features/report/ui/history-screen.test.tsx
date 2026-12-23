import { afterEach, beforeEach, expect, jest, test } from "@jest/globals";
import { act } from "react";
import { createRoot } from "test-renderer";
import { readHistory } from "../history-data";
import { HistoryScreen } from "./history-screen";

jest.mock("react-native", () => ({
  ...jest.requireActual<object>("react-native-web"),
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 2 }),
}));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// Inspect the host elements after React Native Web filters and maps the props.
let root: ReturnType<typeof createRoot>;
beforeEach(async () => {
  const startMs = Date.parse("2026-12-12T22:00:00Z");
  const splitMs = Date.parse("2026-12-13T02:00:00Z");
  const endMs = Date.parse("2026-12-13T06:00:00Z");
  const data = await readHistory(
    () =>
      new Map([
        [
          "2026-12-13",
          {
            window: { startMs, endMs, timeZone: "Europe/Paris" },
            read: async () => [
              { startMs, endMs: splitMs, stage: "core" },
              { startMs: splitMs, endMs, stage: "deep" },
            ],
          },
        ],
      ]),
  );
  root = createRoot({ createRefValue: () => new EventTarget() });
  await act(async () =>
    root.render(<HistoryScreen data={data} onClose={jest.fn()} onRetry={jest.fn()} />),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
});

type ButtonProps = React.AriaAttributes & {
  onClick?: (event: Pick<MouseEvent, "altKey" | "stopPropagation">) => void;
};

function hostButton(name: string) {
  const [found] = root.container.queryAll((node) => {
    if (node.type !== "button") return false;
    const label: unknown = node.props["aria-label"];
    return typeof label === "string"
      ? label.startsWith(name)
      : node.queryAll((child) => child.children.includes(name)).length > 0;
  });
  if (!found) throw new Error("Missing button: " + name);
  return found;
}
const button = (name: string): ButtonProps => hostButton(name).props;
const press = (name: string) =>
  act(async () => {
    const click = button(name).onClick;
    if (typeof click !== "function") throw new Error("Missing click");
    click({ altKey: false, stopPropagation: jest.fn() });
  });
const pressed = (name: string) => button(name)["aria-pressed"];
const expanded = () => button("Changer de période")["aria-expanded"];

test("web announces the active calendar, display mode and date", async () => {
  expect(pressed("Calendrier")).toBe(true);
  expect(pressed("Grille")).toBe(true);
  expect(pressed("Liste")).toBe(false);
  expect(pressed("dimanche 13 décembre")).toBe(true);
  await press("Liste");
  expect(pressed("Grille")).toBe(false);
  expect(pressed("Liste")).toBe(true);
  await press("lundi 14 décembre");
  expect(pressed("dimanche 13 décembre")).toBe(false);
  expect(pressed("lundi 14 décembre")).toBe(true);
});

test("web announces the open picker and current period", async () => {
  expect(expanded()).toBe(false);
  await press("Changer de période");
  expect(expanded()).toBe(true);
  expect(pressed("Décembre")).toBe(true);
  expect(pressed("Novembre")).toBe(false);
  await press("Décembre");
  expect(expanded()).toBe(false);
});

test("web marks only the selected sleep period as pressed in the nightly report", async () => {
  await press("Explorer ma nuit"); // Calendar to summary
  await press("Explorer ma nuit"); // Summary to period details
  expect(pressed("Période 1 sur 2")).toBe(false);
  expect(pressed("Période 2 sur 2")).toBe(true);
  await press("Période 1 sur 2");
  expect(pressed("Période 1 sur 2")).toBe(true);
  expect(pressed("Période 2 sur 2")).toBe(false);
});

test("web skips the redundant plot and exposes the exact date list", async () => {
  await press("1 mois");
  const [plot] = root.container.queryAll((node) => node.props["data-testid"] === "month-plot");
  expect(plot?.props["tabIndex"]).toBe(-1);
  expect(plot?.parent?.props["aria-hidden"]).toBe(true);
  expect(pressed("Calendrier")).toBe(false);
  expect(pressed("1 mois")).toBe(true);
  await press("Liste");
  expect(pressed("13 décembre")).toBe(true);
  await press("14 décembre");
  expect(pressed("13 décembre")).toBe(false);
  expect(pressed("14 décembre")).toBe(true);
});

test.each([
  ["Calendrier", "dimanche 13 décembre", "lundi 14 décembre"],
  ["1 mois", "13 décembre", "14 décembre"],
])("web keeps date buttons mounted when selecting from the %s list", async (mode, night, gap) => {
  await press(mode);
  await press("Liste");
  const missing = hostButton(gap).refValue;
  await press(gap);
  expect(hostButton(gap).refValue === missing).toBe(true);
  expect(pressed(gap)).toBe(true);

  const complete = hostButton(night).refValue;
  await press(night);
  expect(hostButton(night).refValue === complete).toBe(true);
  expect(pressed(night)).toBe(true);
  const buttons = root.container.queryAll((node) => node.type === "button");
  const next = buttons[buttons.indexOf(hostButton(night)) + 1];
  expect(next?.props["aria-label"]).toBe("Explorer ma nuit");
});
