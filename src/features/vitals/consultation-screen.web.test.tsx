import { expect, jest, test } from "@jest/globals";
import { act } from "react";
import { createRoot } from "test-renderer";
import { ConsultationScreen } from "./consultation-screen";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

test("the visible consultation controls inherit French on the web", async () => {
  const root = createRoot({ createRefValue: () => new EventTarget() });
  try {
    await act(async () =>
      root.render(<ConsultationScreen onHome={jest.fn()} readSleep={async () => []} />),
    );
    const controls = root.container.queryAll(
      (node) =>
        node.props["lang"] === "fr" &&
        node.queryAll((child) => child.props["role"] === "checkbox").length === 5,
    );
    expect(controls).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
  }
});
