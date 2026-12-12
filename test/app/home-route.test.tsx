import { expect, test } from "@jest/globals";
import { renderRouter, screen } from "expo-router/testing-library";
import RootLayout from "@/app/_layout";
import HomeRoute from "@/app/index";

test("the root layout opens the home route", async () => {
  await renderRouter({ _layout: RootLayout, index: HomeRoute });
  expect(screen).toHavePathname("/");
  expect(screen.getByRole("header", { name: "SleepReport" })).toBeVisible();
});
