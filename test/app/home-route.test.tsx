import { expect, test } from "@jest/globals";
import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import RootLayout from "@/app/_layout";
import HomeRoute from "@/app/index";

test("the home route presents Minuit and keeps the selected period out of the URL", async () => {
  await renderRouter({ _layout: RootLayout, index: HomeRoute });
  expect(screen).toHavePathname("/");
  expect(screen.getByRole("header", { name: "SleepReport" })).toBeVisible();
  expect(await screen.findByText("Nuit du 12 au 13 décembre")).toBeVisible();
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByLabelText("7 heures 28 minutes de sommeil enregistré")).toBeVisible();
  expect(screen.getByLabelText("Endormissement à 23:12")).toBeVisible();
  expect(screen.getByLabelText("Réveil à 07:04")).toBeVisible();
  expect(screen.getAllByText("24 min")).toHaveLength(2);
  expect(
    screen.getByLabelText("7 heures 52 minutes d’observation, dont 24 minutes d’éveil"),
  ).toBeVisible();
  for (const text of ["7 h 52", "4 h 07", "1 h 46", "1 h 35"])
    expect(screen.getByText(text)).toBeVisible();
  const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
  await press("Explorer ma nuit");
  expect(screen.getByText("Période 2 sur 23", { includeHiddenElements: true })).not.toBeNull();
  expect(
    screen.getByLabelText(
      "Période 2 sur 23, Sommeil profond, 23:36 – 00:17, 41 minutes sur 1 heure 46 minutes cette nuit",
    ),
  ).toBeVisible();
  await press("Période précédente");
  expect(screen.getByText("Période 1 sur 23", { includeHiddenElements: true })).not.toBeNull();
  expect(
    screen.getByLabelText(
      "Période 1 sur 23, Sommeil léger, 23:12 – 23:36, 24 minutes sur 4 heures 7 minutes cette nuit",
    ),
  ).toBeVisible();
  await press("Période suivante");
  expect(
    screen.getByLabelText(
      "Période 2 sur 23, Sommeil profond, 23:36 – 00:17, 41 minutes sur 1 heure 46 minutes cette nuit",
    ),
  ).toBeVisible();
  expect(screen.getByText("Période 2 sur 23", { includeHiddenElements: true })).not.toBeNull();
  const plot = screen.getByRole("button", { name: "Afficher la période sélectionnée" });
  await fireEvent(plot, "layout", { nativeEvent: { layout: { width: 236 } } });
  await fireEvent.press(plot, { nativeEvent: { locationX: 55.75, locationY: 30 } });
  expect(
    screen.getByLabelText(
      "Période 5 sur 23, Éveil, 01:01 – 01:06, 5 minutes sur 24 minutes cette nuit",
    ),
  ).toBeVisible();
  await press("Période 23 sur 23, 06:44 – 07:04, Sommeil léger, 20 minutes");
  expect(screen.getByText("Période 23 sur 23", { includeHiddenElements: true })).not.toBeNull();
  expect(
    screen.getByLabelText(
      "Période 23 sur 23, Sommeil léger, 06:44 – 07:04, 20 minutes sur 4 heures 7 minutes cette nuit",
    ),
  ).toBeVisible();
  expect(screen).toHavePathnameWithParams("/");
  await press("Retour au résumé");
  expect(screen.getByText("Sommeil enregistré")).toBeVisible();
});
