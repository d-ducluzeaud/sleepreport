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

test("web exposes the pressed state when an answer is selected and removed", async () => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  const choice = () => {
    const [button] = root.container.queryAll(
      (node) => node.type === "button" && node.props["aria-label"] === "Fatigue au réveil, Forte",
    );
    if (!button) throw new Error("Missing fatigue option");
    return button.props;
  };
  const toggle = async () => {
    const props: { onClick?: (event: Pick<MouseEvent, "altKey" | "stopPropagation">) => void } =
      choice();
    const click = props.onClick;
    if (typeof click !== "function") throw new Error("Missing click handler");
    await act(async () => {
      click({ altKey: false, stopPropagation: jest.fn() });
    });
  };
  try {
    await act(async () => root.render(<Diary onHome={jest.fn()} />));
    expect(choice()["aria-pressed"]).toBe(false);
    await toggle();
    expect(choice()["aria-pressed"]).toBe(true);
    expect(choice()["aria-selected"]).toBeUndefined();
    await toggle();
    expect(choice()["aria-pressed"]).toBe(false);
  } finally {
    await act(async () => root.unmount());
  }
});
