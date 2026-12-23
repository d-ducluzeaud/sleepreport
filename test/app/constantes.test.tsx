import { expect, test } from "@jest/globals";
import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import RootLayout from "@/app/_layout";
import VitalsRoute from "@/app/constantes";
import HomeRoute from "@/app/index";

test("a direct visit to the simulated vitals screen can return home without passing any readings", async () => {
  await renderRouter(
    { _layout: RootLayout, constantes: VitalsRoute, index: HomeRoute },
    { initialUrl: "/constantes" },
  );
  expect(screen).toHavePathnameWithParams("/constantes");
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByRole("header", { name: "Constantes" })).toBeVisible();
  await fireEvent.press(screen.getByRole("button", { name: "Retour à l’accueil" }));
  expect(screen).toHavePathnameWithParams("/");
  expect(await screen.findByText("Nuit du 12 au 13 décembre")).toBeVisible();
});
