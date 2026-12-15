import { expect, jest, test } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { useColorScheme } from "react-native";
import { HomeScreen } from "./home-screen";

jest.mock("react-native", () => {
  const mock = { useColorScheme: jest.fn() };
  Object.setPrototypeOf(mock, jest.requireActual<object>("react-native"));
  return mock;
});

test.each([
  ["light", "#152239"],
  ["dark", "#f3f6ff"],
] as const)("exposes the app name as a visible heading in %s mode", async (scheme, color) => {
  jest.mocked(useColorScheme).mockReturnValue(scheme);
  await render(<HomeScreen />);
  const heading = screen.getByRole("header", { name: "SleepReport" });
  expect(heading).toBeVisible();
  expect(heading).toHaveStyle({ color });
});
