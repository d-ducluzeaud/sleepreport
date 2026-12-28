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

test.each([
  ["7 jours", "7 au 13 décembre", "Les 7 nuits sont complètes.", "7\u00a0h\u00a029", "19\u00a0min"],
  [
    "30 jours",
    "14 novembre au 13 décembre",
    "28 nuits complètes sur 30. 2 nuits exclues",
    "7\u00a0h\u00a031",
    "20\u00a0min",
  ],
  [
    "6 mois",
    "1er juillet au 31 décembre",
    "172 nuits complètes sur 184. 12 nuits exclues",
    "7\u00a0h\u00a029",
    "20\u00a0min",
  ],
  [
    "12 mois",
    "1er janvier au 31 décembre",
    "341 nuits complètes sur 365. 24 nuits exclues",
    "7\u00a0h\u00a029",
    "20\u00a0min",
  ],
])(
  "previews and shares the same stand-alone sleep summary for %s",
  async (period, dates, coverage, sleep, awake) => {
    const share = jest
      .spyOn(Share, "share")
      .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
    await renderRouter(routes, { initialUrl: "/consultation" });
    await press(period);
    expect(screen.getByRole("button", { name: period, selected: true })).toBeVisible();
    expect(screen.getByText("Du " + dates + " 2026")).toBeVisible();
    await select("Fréquence cardiaque");
    await press("Voir l’aperçu");
    const prefix = "Données simulées. Réveils du " + dates + " 2026, heure de Paris. " + coverage;
    const summary = await screen.findByText(/^Données simulées\. Réveils du /);
    expect(summary.props["selectable"]).toBe(true);
    expect(summary.props["children"]).toContain(prefix);
    expect(summary.props["children"]).toContain(
      "Par nuit complète, on compte en moyenne " +
        sleep +
        " de sommeil et " +
        awake +
        " d’éveil cumulé pendant l’enregistrement. Ce relevé ne permet pas de poser un diagnostic.",
    );
    expect(screen.getByText("6 nuits sur 7")).toBeVisible();
    expect(screen.getByText("58 bpm")).toBeVisible();
    await press("Partager le texte");
    const text = share.mock.calls[0]?.[0].message;
    expect(text).toContain(summary.props["children"]);
    expect(text).toContain("Constantes du 7 au 13 décembre 2026 uniquement");
    expect(text).toContain("6 nuits sur 7 avec mesure");
    expect(text).toContain("2026-12-09   Non mesuré");
    expect(text).not.toMatch(/poignet|Fatigue|journal|respiratoire|SDNN|oxygène/);
    if (period !== "7 jours") {
      expect(text).not.toContain("Endormissement");
      expect(text).toContain("Moyennes par nuit complète");
      expect(text).toContain("décembre");
      expect(screen.queryByText("12 déc. 23:12")).toBeNull();
    }
    await press("Modifier la sélection");
    expect(screen.getByRole("button", { name: period, selected: true })).toBeVisible();
    await press("Annuler");
    await press(reportLink);
    expect(screen.getByRole("button", { name: "7 jours", selected: true })).toBeVisible();
  },
);

test("an annual sleep-only report contains twelve monthly rows and no weekly readings", async () => {
  const share = jest
    .spyOn(Share, "share")
    .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
  await renderRouter(routes, { initialUrl: "/consultation" });
  await press("12 mois");
  await press("Voir l’aperçu");
  await screen.findByText("Moyennes par nuit complète");
  expect(screen.getAllByText(/^[0-9]+\/[0-9]+ nuits complètes$/)).toHaveLength(12);
  expect(screen.getByText("1–31 janvier")).toBeVisible();
  expect(screen.getByText("1–28 février")).toBeVisible();
  expect(screen.getByText("1–31 décembre")).toBeVisible();
  expect(screen.queryByText(/Constantes|Réveil du /)).toBeNull();
  await press("Partager le texte");
  const text = share.mock.calls[0]?.[0].message;
  expect(text).toContain("1–31 décembre · 29/31 · 7 h 30 · 20 min");
  expect(text).not.toMatch(
    /Constantes|bpm|cardiaque|Fatigue|journal|respiratoire|poignet|SDNN|oxygène/,
  );
});
