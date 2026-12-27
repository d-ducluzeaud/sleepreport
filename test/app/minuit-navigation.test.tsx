import { expect, test } from "@jest/globals";
import { fireEvent } from "@testing-library/react-native";
import { router } from "expo-router";
import { renderRouter, screen } from "expo-router/testing-library";
import RootLayout from "@/app/_layout";
import VitalsRoute from "@/app/constantes";
import HomeRoute from "@/app/index";
import JournalRoute from "@/app/journal";

const routes = {
  _layout: RootLayout,
  index: HomeRoute,
  constantes: VitalsRoute,
  journal: JournalRoute,
};
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));
const vitals = "Constantes, Du 7 au 13 décembre 2026";
const journal = "Journal du matin, Réveil du 13 décembre 2026";

test("the morning summary opens both dated views and returns without stacking home screens", async () => {
  await renderRouter(routes);
  await screen.findByText("Sommeil enregistré");
  await press(vitals);
  expect(screen).toHavePathnameWithParams("/constantes");
  expect(screen.getByText("Du 7 au 13 décembre 2026")).toBeVisible();
  await press("Retour à l’accueil");
  expect(screen).toHavePathnameWithParams("/");
  expect(router.canGoBack()).toBe(false);

  await press(journal);
  expect(screen).toHavePathnameWithParams("/journal");
  expect(screen.getByText("Nuit du 12 au 13 décembre 2026")).toBeVisible();
  const choice = "Fatigue au réveil, Forte";
  await press(choice);
  expect(button(choice)).toBeSelected();
  await press("Accueil");
  expect(screen).toHavePathnameWithParams("/");
  expect(router.canGoBack()).toBe(false);
  await press(journal);
  expect(button(choice)).not.toBeSelected();
});

test("the dated shortcuts stay off period details and other nights in the calendar", async () => {
  await renderRouter(routes);
  await screen.findByText("Sommeil enregistré");
  await press("Explorer ma nuit");
  expect(screen.getByText("Chronologie")).toBeVisible();
  expect(screen.queryByRole("button", { name: /^(Constantes|Journal du matin)/ })).toBeNull();
  await press("Retour au résumé");
  await press("Tendances");
  await press(/jeudi 31 décembre 2026/);
  await press("Explorer ma nuit");
  expect(await screen.findByText("Nuit du 30 au 31 décembre")).toBeVisible();
  expect(screen.getByText("Sommeil enregistré")).toBeVisible();
  expect(screen.queryByRole("button", { name: /^(Constantes|Journal du matin)/ })).toBeNull();
  await press("Retour aux tendances");
  await press("Retour à ma nuit");
  expect(button(vitals)).toBeVisible();
  expect(button(journal)).toBeVisible();
});
