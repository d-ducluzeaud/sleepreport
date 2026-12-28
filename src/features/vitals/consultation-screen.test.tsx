import { beforeEach, expect, jest, test } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Share, useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { ConsultationScreen } from "./consultation-screen";
import type { ConsultationSleep } from "@/domain/consultation";

const mockSharePdf = jest.fn<(payload: string) => Promise<void>>();

jest.mock("expo", () => ({
  requireOptionalNativeModule: (name: string) =>
    name === "ConsultationPdf" ? { share: (payload: string) => mockSharePdf(payload) } : null,
}));

jest.mock("react-native", () => {
  const mock = { useWindowDimensions: jest.fn<typeof useWindowDimensions>() };
  Object.setPrototypeOf(mock, jest.requireActual<object>("react-native"));
  return mock;
});

beforeEach(() => {
  mockSharePdf.mockReset().mockResolvedValue(undefined);
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 375, height: 667, fontScale: 1, scale: 2 });
});

const nights = [7, 8, 9, 10, 11, 12, 13].map((day) => ({
  date: `2026-12-${String(day).padStart(2, "0")}`,
  onset: `${day - 1} déc. 23:12`,
  wake: `${day} déc. 07:04`,
  sleep: "7 h 28",
  awake: "24 min",
  sleepMinutes: 448,
  awakeMinutes: 24,
}));
const week = {
  period: "7 jours",
  complete: 7,
  total: 7,
  sleep: "7 h 28",
  awake: "24 min",
  sleepMinutes: 448,
  awakeMinutes: 24,
  nights: nights,
  months: [],
} as const;

function consultation(
  readSleep: () => Promise<ConsultationSleep | null> = async () => week,
  onHome = jest.fn<() => void>(),
) {
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 20, bottom: 0, left: 0, right: 0 }}>
      <ConsultationScreen onHome={onHome} readSleep={readSleep} />
    </SafeAreaInsetsContext.Provider>
  );
}

function show(...props: Parameters<typeof consultation>) {
  return render(consultation(...props));
}

const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
const preview = () => press("Voir l’aperçu");

test("starts with sleep alone and previews all seven nights across midnight", async () => {
  await show();
  expect(screen.getByRole("header", { name: "Rapport médecin" })).toBeVisible();
  expect(screen.getByText("Données simulées")).toBeVisible();
  expect(screen.getByText("Du 7 au 13 décembre 2026")).toBeVisible();
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(5);
  await preview();
  expect(await screen.findByRole("header", { name: "Aperçu du rapport" })).toBeVisible();
  expect(screen.getByText("Sommeil seul")).toBeVisible();
  expect(screen.queryByText(/sans horaire de mesure/)).toBeNull();
  expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  expect(screen.queryByText("Fréquence cardiaque")).toBeNull();
  expect(screen.getByText(/ne permet pas de poser un diagnostic/)).toBeVisible();
  expect(screen.getAllByText("7 h 28")).toHaveLength(7);
  expect(screen.getAllByText("24 min")).toHaveLength(7);
  expect(screen.getByText("6 déc. 23:12")).toBeVisible();
  expect(screen.getByText("13 déc. 07:04")).toBeVisible();
});

const toggle = (name: string) => fireEvent.press(screen.getByRole("checkbox", { name }));
const heart = "Fréquence cardiaque";
const breaths = "Fréquence respiratoire";

test.each([
  [1, "row"],
  [1.2, "row"],
  [2, "column"],
] as const)(
  "lays out all nightly fields at font scale %s in a %s",
  async (fontScale, flexDirection) => {
    jest
      .mocked(useWindowDimensions)
      .mockReturnValue({ width: 375, height: 667, fontScale, scale: 2 });
    await show();
    for (const choice of screen.getAllByRole("checkbox")) await fireEvent.press(choice);
    await preview();
    const fields = await screen.findAllByLabelText(
      /^(Sommeil enregistré|Éveil cumulé|Endormissement|Réveil|Fréquence cardiaque|Fréquence respiratoire|Saturation en oxygène|Température au poignet \(écart\)|Variabilité de la fréquence cardiaque), /,
    );
    expect(fields).toHaveLength(7 * 9);
    for (const field of fields) {
      expect(field).toHaveStyle({ flexDirection, minHeight: 44 });
      expect(field).toHaveProp("accessible", true);
      expect(field).not.toHaveProp("onPress");
    }
  },
);

test("keeps the compact web preview layout", async () => {
  const os = jest.replaceProperty(Platform, "OS", "web");
  try {
    await show();
    await toggle(heart);
    await preview();
    const field = await screen.findByLabelText("Fréquence cardiaque, 58 battements par minute");
    expect(field).not.toHaveStyle({ minHeight: 44 });
  } finally {
    os.restore();
  }
});

test("edits a selection without retaining dropped measurements and clears it on exit", async () => {
  const home = jest.fn<() => void>();
  await show(undefined, home);
  await toggle(heart);
  await toggle(breaths);
  expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(2);
  await preview();
  expect(await screen.findByText("58 bpm")).toBeVisible();
  expect(screen.getByLabelText("Fréquence cardiaque, 58 battements par minute")).toBeVisible();
  expect(screen.getByText("14,5 resp./min")).toBeVisible();
  expect(screen.getByText(/sans horaire de mesure/)).toBeVisible();
  expect(screen.getAllByText("Aucune mesure")).toHaveLength(2);
  expect(screen.getAllByText("6 nuits sur 7")).toHaveLength(2);
  expect(screen.queryByText("Saturation en oxygène")).toBeNull();
  await press("Modifier la sélection");
  expect(screen.getByRole("checkbox", { name: heart, checked: true })).toBeVisible();
  await toggle(heart);
  await preview();
  expect(await screen.findByText("14,5 resp./min")).toBeVisible();
  expect(screen.queryByText(heart)).toBeNull();
  expect(screen.queryByLabelText(/battements par minute/)).toBeNull();
  expect(screen.queryByText("58 bpm")).toBeNull();
  await press("Annuler");
  expect(home).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole("checkbox", { checked: false })).toHaveLength(5);
});

test("covers the other measurements with signed differences, zero and gaps", async () => {
  await show();
  await toggle("Saturation en oxygène");
  expect(screen.getByText("Température au poignet (écart)")).toBeVisible();
  await toggle("Température au poignet (écart)");
  await toggle("Variabilité de la fréquence cardiaque");
  await preview();
  expect(await screen.findByText("96 %")).toBeVisible();
  expect(screen.getByText("−0,2 °C")).toBeVisible();
  expect(screen.getByText("0 °C")).toBeVisible();
  expect(screen.getByText("+0,3 °C")).toBeVisible();
  for (const spoken of ["moins 0,2", "0", "plus 0,3"]) {
    expect(
      screen.getByLabelText(
        `Température au poignet (écart), ${spoken} degré Celsius par rapport à la référence simulée`,
      ),
    ).toBeVisible();
  }
  expect(screen.getByLabelText("Température au poignet (écart), aucune mesure")).toBeVisible();
  expect(screen.getByLabelText("Saturation en oxygène, 96 pour cent")).toBeVisible();
  expect(screen.getAllByText("Température au poignet (écart)")).toHaveLength(7);
  expect(screen.getByText("48 ms")).toBeVisible();
  expect(screen.getAllByText("Aucune mesure")).toHaveLength(3);
  expect(screen.getByText(/référence simulée/)).toBeVisible();
  expect(screen.queryByText(breaths)).toBeNull();
});

test("cancelling while reading cannot bring back an old selection", async () => {
  let resolve!: (value: ConsultationSleep | null) => void;
  const pending = new Promise<ConsultationSleep | null>((done) => {
    resolve = done;
  });
  const read = jest
    .fn<() => Promise<ConsultationSleep | null>>()
    .mockReturnValueOnce(pending)
    .mockResolvedValue(week);
  await show(read);
  await toggle(heart);
  await preview();
  expect(screen.getByText("Préparation du rapport…")).toBeVisible();
  await press("Annuler");
  await preview();
  expect(await screen.findByText("Sommeil seul")).toBeVisible();
  await act(async () => {
    resolve(week);
    await pending;
  });
  expect(screen.queryByText("58 bpm")).toBeNull();
});

test("withholds the report on read failure and incomplete weeks, then retries", async () => {
  const read = jest
    .fn<() => Promise<ConsultationSleep | null>>()
    .mockRejectedValueOnce(new Error("synthetic issue"))
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...week, nights: nights.slice(1) })
    .mockResolvedValue(week);
  await show(read);
  await toggle(heart);
  await preview();
  expect(await screen.findByText("Rapport indisponible.")).toBeVisible();
  expect(screen.queryByText(/synthetic issue/)).toBeNull();
  await press("Réessayer");
  expect(await screen.findByText("Aucune nuit pour cette période.")).toBeVisible();
  await press("Réessayer");
  expect(await screen.findByText("Rapport indisponible.")).toBeVisible();
  expect(screen.queryByText("58 bpm")).toBeNull();
  await press("Réessayer");
  expect(await screen.findByText("58 bpm")).toBeVisible();
});

test("uses space once per web keystroke without scrolling the page", async () => {
  const os = jest.replaceProperty(Platform, "OS", "web");
  try {
    await show();
    const preventDefault = jest.fn();
    const key = (value: string, repeat = false) =>
      fireEvent(screen.getByRole("checkbox", { name: heart }), "keyDown", {
        nativeEvent: { key: value, repeat },
        preventDefault,
      });
    await key("Tab");
    expect(preventDefault).not.toHaveBeenCalled();
    await key(" ");
    await key(" ", true);
    expect(preventDefault).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("checkbox", { name: heart, checked: true })).toBeVisible();
  } finally {
    os.restore();
  }
});

test("focuses the new heading only once after changing step", async () => {
  const focus = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => {});
  try {
    await show();
    await preview();
    const heading = await screen.findByRole("header", { name: "Aperçu du rapport" });
    await fireEvent(heading, "layout");
    await fireEvent(heading, "layout");
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith(expect.anything(), "focus");
  } finally {
    focus.mockRestore();
  }
});

test("removes the previous numbers and sharing action when the source changes", async () => {
  const share = () => screen.queryByRole("button", { name: "Partager le texte" });
  const { rerender } = await show();
  expect(share()).toBeNull();
  await toggle(heart);
  await preview();
  expect(await screen.findByText("58 bpm")).toBeVisible();
  expect(share()).toBeVisible();
  let reject!: (reason: Error) => void;
  const pending = new Promise<ConsultationSleep | null>((_, fail) => {
    reject = fail;
  });
  await rerender(consultation(() => pending));
  expect(screen.getByText("Préparation du rapport…")).toBeVisible();
  expect(screen.queryByText("58 bpm")).toBeNull();
  expect(share()).toBeNull();
  await rerender(consultation(async () => week));
  expect(await screen.findByText("58 bpm")).toBeVisible();
  await act(async () => {
    reject(new Error("superseded"));
    await pending.catch(() => {});
  });
  expect(share()).toBeVisible();
  expect(screen.queryByText("Rapport indisponible.")).toBeNull();
});

test("switching periods cannot display or share a stale weekly response", async () => {
  const read = jest.fn<() => Promise<ConsultationSleep | null>>().mockResolvedValue(week);
  await show(read);
  await press("12 mois");
  await preview();
  expect(await screen.findByText("Rapport indisponible.")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Partager le texte" })).toBeNull();
  expect(screen.queryByText("7 h 28")).toBeNull();
  await press("Modifier la sélection");
  await press("7 jours");
  await preview();
  expect(await screen.findByText("13 déc. 07:04")).toBeVisible();
});

const pdfButton = "Partager le PDF";
const textButton = "Partager le texte";

test("the iPhone PDF requires an explicit press after preview and omits withdrawn readings", async () => {
  await show();
  expect(screen.queryByRole("button", { name: pdfButton })).toBeNull();
  await toggle(heart);
  await preview();
  expect(await screen.findByRole("button", { name: pdfButton })).toBeVisible();
  expect(screen.getByText(/Une copie peut être conservée hors de l’application/)).toBeVisible();
  await press("Modifier la sélection");
  await toggle(heart);
  await toggle("Température au poignet (écart)");
  await preview();
  expect(await screen.findByText("−0,2 °C")).toBeVisible();
  expect(mockSharePdf).not.toHaveBeenCalled();
  await press(pdfButton);
  expect(mockSharePdf).toHaveBeenCalledTimes(1);
  const payload = mockSharePdf.mock.calls[0]?.[0];
  expect(payload).toContain('"values":["−0,2","0","+0,1","—","+0,3","−0,1","+0,2"]');
  expect(payload).toContain('"onset":"12 déc. 23:12"');
  expect(payload).toContain('"wake":"13 déc. 07:04"');
  expect(payload).not.toMatch(/bpm|cardiaque|journal|points|spoken|color|sleepMinutes/);
});

test("a pending PDF blocks duplicate presses and text sharing until the sheet is dismissed", async () => {
  const dismissal = Promise.withResolvers<void>();
  mockSharePdf.mockReturnValueOnce(dismissal.promise);
  const text = jest
    .spyOn(Share, "share")
    .mockResolvedValue({ action: Share.dismissedAction, activityType: undefined });
  try {
    await show();
    await preview();
    await screen.findByRole("button", { name: pdfButton });
    await act(async () => {
      await press(pdfButton);
      await press(pdfButton);
      await press(textButton);
    });
    expect(mockSharePdf).toHaveBeenCalledTimes(1);
    expect(text).not.toHaveBeenCalled();
    for (const name of [pdfButton, textButton]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    await act(async () => {
      dismissal.resolve();
      await dismissal.promise;
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: pdfButton })).toBeEnabled();
    await press(textButton);
    expect(text).toHaveBeenCalledTimes(1);
  } finally {
    text.mockRestore();
  }
});

test("PDF errors show only a fixed message and allow retry", async () => {
  mockSharePdf.mockRejectedValueOnce(new Error("synthetic-marker"));
  await show();
  await preview();
  await screen.findByRole("button", { name: pdfButton });
  await press(pdfButton);
  expect(await screen.findByRole("alert")).toHaveTextContent("Partage indisponible. Réessayez.");
  expect(screen.queryByText(/synthetic-marker/)).toBeNull();
  await press(pdfButton);
  expect(mockSharePdf).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("alert")).toBeNull();
});
