import { expect, jest, test } from "@jest/globals";
import { fireEvent, within } from "@testing-library/react-native";
import { renderRouter, screen } from "expo-router/testing-library";
import { AccessibilityInfo, ScrollView, useWindowDimensions, View } from "react-native";
import RootLayout from "@/app/_layout";
import HomeRoute from "@/app/index";

jest.mock("react-native", () => {
  const mock = { useWindowDimensions: jest.fn<typeof useWindowDimensions>() };
  Object.setPrototypeOf(mock, jest.requireActual<object>("react-native"));
  return mock;
});

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const press = (name: string | RegExp) => fireEvent.press(button(name));

async function openHistory(fontScale = 1) {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 390, height: 844, fontScale, scale: 2 });
  await renderRouter({ _layout: RootLayout, index: HomeRoute });
  await screen.findByText("Nuit du 12 au 13 décembre");
  await press("Tendances");
  expect(await screen.findByText("29 nuits complètes sur 31")).toBeVisible();
}

test("from the calendar to the first wake and back to the same date and list", async () => {
  await openHistory();
  expect(screen.getByRole("button", { name: "Calendrier", selected: true })).toBeVisible();
  await press("Liste");
  await press(/vendredi 4 décembre 2026/);
  expect(screen.getByText("Aucune donnée pour cette nuit")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Explorer ma nuit" })).toBeNull();
  await press(/vendredi 18 décembre 2026/);
  expect(screen.getByText("23 min sans données")).toBeVisible();
  await press("Explorer ma nuit");
  expect(screen.getByText("Nuit incomplète")).toBeVisible();
  await press("Retour aux tendances");
  await press(/dimanche 13 décembre 2026/);
  expect(screen.getByText("24 min d’éveil")).toBeVisible();
  await press("Explorer ma nuit");
  await press("Explorer ma nuit");
  await press(/Période 5 sur 23, 01:01 – 01:06/);
  expect(screen.getByLabelText(/Éveil, 01:01 – 01:06, 5 minutes sur 24 minutes/)).toBeVisible();
  await press("Retour au résumé");
  await press("Retour aux tendances");
  expect(screen.getByRole("button", { name: "Liste", selected: true })).toBeVisible();
  const focus = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => {});
  await fireEvent(button("Explorer ma nuit"), "layout", {
    nativeEvent: { layout: { width: 320 } },
  });
  expect(focus).toHaveBeenCalledWith(
    expect.objectContaining({
      props: expect.objectContaining({ accessibilityLabel: "Explorer ma nuit" }),
    }),
    "focus",
  );
  focus.mockRestore();
  expect(
    screen.getByRole("button", { name: /dimanche 13 décembre 2026/, selected: true }),
  ).toBeVisible();
  expect(screen).toHavePathnameWithParams("/");
  await press("Retour à ma nuit");
  expect(screen.getByText("Sommeil enregistré")).toBeVisible();
});

test("month and semester means use complete nights and preserve the selected morning", async () => {
  await openHistory();
  await press("1 mois");
  expect(screen.getByText("7 h 30")).toBeVisible();
  await press("6 mois");
  expect(screen.getByText("7 h 29")).toBeVisible();
  expect(screen.getByText("172 nuits complètes sur 184")).toBeVisible();
  await press(/Décembre 2026, 29 nuits complètes/);
  expect(screen.getByRole("button", { name: "1 mois", selected: true })).toBeVisible();
  await press("Calendrier");
  expect(
    screen.getByRole("button", { name: /dimanche 13 décembre 2026/, selected: true }),
  ).toBeVisible();
});

test("the period chooser stays within 2026, clamps the 31st, and reaches both clock changes", async () => {
  await openHistory();
  await press(/jeudi 31 décembre 2026/);
  await press(/Changer de période/);
  expect(screen.getByRole("button", { name: /Changer de période/, expanded: true })).toBeVisible();
  await press("Février");
  expect(screen.getByRole("button", { name: /Changer de période/, expanded: false })).toBeVisible();
  expect(
    screen.getByRole("button", { name: /samedi 28 février 2026/, selected: true }),
  ).toBeVisible();
  await press(/Changer de période/);
  await press("Mars");
  await press(/dimanche 29 mars 2026/);
  expect(screen.getByText("23:41 – 09:32")).toBeVisible();
  await press("6 mois");
  expect(screen.getByText("169 nuits complètes sur 181")).toBeVisible();
  await press(/Changer de période/);
  await press("Juillet – décembre");
  expect(screen.getByText("172 nuits complètes sur 184")).toBeVisible();
  await press(/Octobre 2026, 29 nuits complètes/);
  await press("Calendrier");
  await press(/dimanche 25 octobre 2026/);
  expect(screen.getByText("23:53 – 07:47")).toBeVisible();
});

const viewMock: { prototype: React.ComponentRef<typeof View> } = View;

async function layoutDetailCard() {
  // Only the detail card mounts when a different list date is selected.
  await fireEvent.layout(screen.getByTestId("history-detail"), { y: 60, height: 168 });
}

async function expectSelectionRevealed(trigger = layoutDetailCard) {
  const scrollMock: { prototype: React.ComponentRef<typeof ScrollView> } = ScrollView;
  const scrollTo = jest.mocked(scrollMock.prototype.scrollTo).mockClear();
  const measure = jest.spyOn(viewMock.prototype, "measureLayout").mockClear();
  measure.mockImplementationOnce((content, reveal) => {
    expect(content).toBeTruthy();
    reveal(0, 975, 350, 240);
  });
  await trigger();
  expect(scrollTo).toHaveBeenCalledWith({ y: 959, animated: false });
  expect(measure.mock.contexts[0]).toMatchObject({ props: { testID: "history-selection" } });
}

test.each(["Calendrier", "1 mois"])(
  "reveals a newly selected night, a repeated selection and a missing night in the %s list",
  async (mode) => {
    await openHistory();
    await press(mode);
    await press("Liste");
    await press(/\b8 décembre 2026,/);
    await expectSelectionRevealed();
    await expectSelectionRevealed(() => press(/\b8 décembre 2026,/));
    await press(/\b4 décembre 2026,/);
    expect(screen.getByText("Aucune donnée pour cette nuit")).toBeVisible();
    await expectSelectionRevealed();
  },
);

test("web restores focus and reveals the chosen night without a layout currentTarget", async () => {
  await openHistory();
  await press("Liste");
  await press(/jeudi 31 décembre 2026/);
  await press("Explorer ma nuit");
  await press("Retour aux tendances");
  expect(
    screen.getByRole("button", { name: /jeudi 31 décembre 2026/, selected: true }),
  ).toBeVisible();

  const original = Object.getOwnPropertyDescriptor(AccessibilityInfo, "sendAccessibilityEvent");
  if (!original) throw new Error("Missing native focus API in test setup");
  const focus = jest.spyOn(viewMock.prototype, "focus").mockClear();
  Object.assign(AccessibilityInfo, { sendAccessibilityEvent: undefined });
  try {
    await fireEvent(button("Explorer ma nuit"), "layout", {
      nativeEvent: { layout: { width: 320 } },
    });
    expect(focus.mock.contexts[0]).toMatchObject({
      props: { accessibilityLabel: "Explorer ma nuit" },
    });
    await expectSelectionRevealed();
  } finally {
    Object.defineProperty(AccessibilityInfo, "sendAccessibilityEvent", original);
  }
});

test.each(["Calendrier", "1 mois", "Grand texte"])(
  "returns to the selected row and its summary in %s",
  async (mode) => {
    await openHistory(mode === "Grand texte" ? 1.6 : 1);
    if (mode === "1 mois") await press("1 mois");
    if (mode !== "Grand texte") await press("Liste");
    await press(/13 décembre 2026,/);
    const target = () => screen.getByTestId("history-selection");
    expect(
      within(target()).getByRole("button", { name: /13 décembre 2026,/, selected: true }),
    ).toBeVisible();
    expect(within(target()).getByText("24 min d’éveil")).toBeVisible();
    expect(within(target()).queryByRole("button", { name: /14 décembre 2026,/ })).toBeNull();
    await press("Explorer ma nuit");
    await press("Retour aux tendances");
    await expectSelectionRevealed();
  },
);

test("monthly insights select a real night and follow the reading period", async () => {
  await openHistory();
  expect(screen.queryByText("Repères du mois")).toBeNull();
  await press("1 mois");
  expect(screen.getByText("Repères du mois")).toBeVisible();
  expect(screen.getByText(/Moins d’une minute d’écart avec novembre/)).toBeVisible();
  expect(screen.getByText(/15 min de plus le week-end/)).toBeVisible();
  expect(screen.getByText(/8 nuits le week-end et 21 en semaine/)).toBeVisible();
  expect(
    screen.getByText(/28 min de plus le week-end \(48 nuits le week-end et 124 en semaine\)/),
  ).toBeVisible();
  expect(screen.getByText(/1 h 41 d’écart/)).toBeVisible();
  const focus = jest
    .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
    .mockImplementation(() => {});
  try {
    for (const count of [1, 2]) {
      await press(/Sélectionner la nuit la plus courte, 31 décembre 2026/);
      expect(screen.getByText("Nuit du 30 au 31 décembre")).toBeVisible();
      await fireEvent(button("Explorer ma nuit"), "layout", {
        nativeEvent: { layout: { width: 320 } },
      });
      expect(focus).toHaveBeenCalledTimes(count);
    }
  } finally {
    focus.mockRestore();
  }
  await press("Explorer ma nuit");
  expect(screen.getByLabelText("6 heures 36 minutes de sommeil enregistré")).toBeVisible();
  await press("Retour aux tendances");
  await press("Liste");
  await press(/Sélectionner la nuit la plus longue, 27 décembre 2026/);
  expect(screen.getByRole("button", { name: /^27 décembre 2026,/, selected: true })).toBeVisible();
  await press(/Changer de période/);
  await press("Janvier");
  expect(screen.getByText("Repères du mois")).toBeVisible();
  expect(screen.queryByText(/écart avec novembre/)).toBeNull();
  expect(screen.queryByRole("button", { name: /Sélectionner la nuit .*décembre/ })).toBeNull();
  await press("6 mois");
  expect(screen.queryByText("Repères du mois")).toBeNull();
});
