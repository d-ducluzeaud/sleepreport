import { expect, test } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { HomeScreen } from "./home-screen";

test("exposes the app name as a visible, accessible heading", async () => {
  await render(<HomeScreen />);
  expect(screen.getByRole("header", { name: "SleepReport" })).toBeVisible();
});
