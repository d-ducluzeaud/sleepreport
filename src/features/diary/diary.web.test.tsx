import { expect, jest, test } from "@jest/globals";
import { act } from "react";
import { createRoot } from "test-renderer";
import { Diary } from "./diary";

jest.mock("react-native", () => ({
  ...jest.requireActual<object>("react-native-web"),
  useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 2 }),
}));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: jest.requireActual<{ View: unknown }>("react-native-web").View,
}));

const fatigue = "Fatigue au réveil, Forte";

function diaryControls() {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  const button = (name: string) => {
    const [control] = root.container.queryAll(
      (node) =>
        node.type === "button" &&
        (node.props["aria-label"] === name ||
          node.queryAll((child) => child.children.includes(name)).length > 0),
    );
    if (!control) throw new Error("Missing button: " + name);
    return control.props;
  };
  const press = async (name: string) => {
    const props: { onClick?: (event: Pick<MouseEvent, "altKey" | "stopPropagation">) => void } =
      button(name);
    const click = props.onClick;
    if (typeof click !== "function") throw new Error("Missing click handler");
    await act(async () => click({ altKey: false, stopPropagation: jest.fn() }));
  };
  return { root, button, press };
}

test("web exposes the pressed state when an answer is selected and removed", async () => {
  const { root, button, press } = diaryControls();
  try {
    await act(async () => root.render(<Diary onHome={jest.fn()} />));
    expect(button(fatigue)["aria-pressed"]).toBe(false);
    await press(fatigue);
    expect(button(fatigue)["aria-pressed"]).toBe(true);
    expect(button(fatigue)["aria-selected"]).toBeUndefined();
    await press(fatigue);
    expect(button(fatigue)["aria-pressed"]).toBe(false);
  } finally {
    await act(async () => root.unmount());
  }
});

// The Expo preset's window lacks the browser event API.
function browserEvents() {
  const events = new EventTarget();
  const add = jest.fn(events.addEventListener.bind(events));
  const remove = jest.fn(events.removeEventListener.bind(events));
  const previous = {
    addEventListener: Object.getOwnPropertyDescriptor(window, "addEventListener"),
    removeEventListener: Object.getOwnPropertyDescriptor(window, "removeEventListener"),
  };
  Object.defineProperties(window, {
    addEventListener: { configurable: true, value: add },
    removeEventListener: { configurable: true, value: remove },
  });
  return {
    dispatch: (type: string, persisted = false) =>
      act(async () => {
        events.dispatchEvent(Object.assign(new Event(type), { persisted }));
      }),
    restore() {
      for (const key of ["addEventListener", "removeEventListener"] as const) {
        if (previous[key]) Object.defineProperty(window, key, previous[key]);
        else Reflect.deleteProperty(window, key);
      }
    },
    add,
    remove,
  };
}

test.each([
  ["pagehide", "edit"],
  ["pagehide", "review"],
  ["pageshow", "edit"],
  ["pageshow", "review"],
] as const)("persisted %s resets the journal from %s without navigating", async (event, step) => {
  const { root, button, press } = diaryControls();
  const browser = browserEvents();
  const home = jest.fn();
  const text = (value: string) => root.container.queryAll((node) => node.children.includes(value));
  try {
    await act(async () => root.render(<Diary onHome={home} />));
    await press(fatigue);
    await press("Sommeil réparateur, Non");
    if (step === "review") await press("Relire mes réponses");
    await browser.dispatch("blur");
    await browser.dispatch("focus");
    await browser.dispatch("pagehide");
    await browser.dispatch("pageshow");
    if (step === "review") {
      expect(text("Mes réponses")).toHaveLength(1);
      expect(text("Sans réponse")).toHaveLength(2);
    } else {
      expect(button(fatigue)["aria-pressed"]).toBe(true);
    }
    await browser.dispatch(event, true);
    expect(text("Journal du matin")).toHaveLength(1);
    expect(button(fatigue)["aria-pressed"]).toBe(false);
    expect(button("Sommeil réparateur, Non")["aria-pressed"]).toBe(false);
    await press("Relire mes réponses");
    expect(text("Sans réponse")).toHaveLength(4);
    expect(home).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    browser.restore();
  }
  for (const [type, listener] of browser.add.mock.calls) {
    if (type === "pageshow" || type === "pagehide")
      expect(browser.remove).toHaveBeenCalledWith(type, listener);
  }
});
