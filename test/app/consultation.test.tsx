import VitalsRoute from "@/app/constantes";
import { afterEach, expect, jest, test } from "@jest/globals";
import { fireEvent } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { Share } from "react-native";
import RootLayout from "@/app/_layout";
import HomeRoute from "@/app/index";
import ConsultationRoute from "@/app/consultation";

const routes = { _layout: RootLayout, index: HomeRoute, consultation: ConsultationRoute };
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole("button", { name }));
const reportLink = /^Rapport médecin/;
const select = (name: string) => fireEvent.press(screen.getByRole("checkbox", { name }));
afterEach(() => {
  jest.restoreAllMocks();
});

test("preview, revise and share only the last choice from the seven actual sleep nights", async () => {
  const share = jest
    .spyOn(Share, "share")
    .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
  await renderRouter(routes);
  await screen.findByText("Sommeil enregistré");
  await press(reportLink);
  expect(screen).toHavePathnameWithParams("/consultation");
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(5);
  await select("Fréquence cardiaque");
  await press("Voir l’aperçu");
  await screen.findByText("Aperçu du rapport");
  expect(share).not.toHaveBeenCalled();
  await press("Modifier la sélection");
  await select("Fréquence cardiaque");
  await select("Saturation en oxygène");
  await press("Voir l’aperçu");
  await screen.findByText("Aperçu du rapport");
  await press("Partager le texte");
  expect(share).toHaveBeenCalledTimes(1);
  const text = share.mock.calls[0]?.[0].message;
  expect(text).toContain("12 déc. 23:12 → 13 déc. 07:04 · 7 h 28 · 24 min");
  expect(text).toContain("Saturation en oxygène");
  expect(text).toContain("2026-12-08   Non mesuré");
  expect(text).not.toMatch(/bpm|cardiaque|Fatigue|journal|respiratoire|poignet/);
  await press("Annuler");
  await screen.findByText("Sommeil enregistré");
  await press(reportLink);
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(5);
});
test("direct access opens with no opt-in and cancellation produces no share", async () => {
  const share = jest.spyOn(Share, "share");
  await renderRouter(routes, { initialUrl: "/consultation" });
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(5);
  await select("Température au poignet (écart)");
  await press("Annuler");
  expect(screen).toHavePathnameWithParams("/");
  expect(share).not.toHaveBeenCalled();
});
test("opening the report from the vitals chart also starts with no disclosure", async () => {
  await renderRouter({ ...routes, constantes: VitalsRoute }, { initialUrl: "/constantes" });
  await press("Préparer le rapport médecin");
  expect(screen).toHavePathnameWithParams("/consultation");
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(5);
  await press("Annuler");
  expect(screen).toHavePathnameWithParams("/");
});
