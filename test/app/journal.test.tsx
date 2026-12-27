import { expect, test } from "@jest/globals";
import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import RootLayout from "@/app/_layout";
import HomeRoute from "@/app/index";
import JournalRoute from "@/app/journal";

test("opening the journal directly keeps answers off the URL and discards them on exit", async () => {
  const routes = { _layout: RootLayout, index: HomeRoute, journal: JournalRoute };
  const openJournal = () => renderRouter(routes, { initialUrl: "/journal" });
  await openJournal();
  expect(screen.getByRole("header", { name: "Journal du matin" })).toBeVisible();
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByText("Nuit du 12 au 13 décembre 2026")).toBeVisible();
  const button = (name: string) => screen.getByRole("button", { name });
  const choice = "Fatigue au réveil, Forte";
  await fireEvent.press(button(choice));
  expect(button(choice)).toBeSelected();
  expect(screen).toHavePathnameWithParams("/journal");
  await fireEvent.press(button("Relire mes réponses"));
  expect(screen).toHavePathnameWithParams("/journal");
  await fireEvent.press(button("Accueil"));
  expect(screen).toHavePathnameWithParams("/");
  expect(await screen.findByText("Sommeil enregistré")).toBeVisible();
  await screen.unmount();
  await openJournal();
  expect(button(choice)).not.toBeSelected();
});
