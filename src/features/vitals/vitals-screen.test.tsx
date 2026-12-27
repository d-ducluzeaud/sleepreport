import { expect, jest, test } from "@jest/globals";
import { useWindowDimensions } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { VitalsScreen } from "./vitals-screen";

jest.mock("react-native", () => {
  const mock = { useWindowDimensions: jest.fn<typeof useWindowDimensions>() };
  Object.setPrototypeOf(mock, jest.requireActual<object>("react-native"));
  return mock;
});

function showScreen(fontScale: number, width = 375) {
  jest.mocked(useWindowDimensions).mockReturnValue({ width, height: 667, fontScale, scale: 2 });
  return render(
    <SafeAreaInsetsContext.Provider value={{ top: 20, bottom: 0, left: 0, right: 0 }}>
      <VitalsScreen onHome={() => {}} />
    </SafeAreaInsetsContext.Provider>,
  );
}

test("each trend names its unit and keeps the seven wake dates aligned across independent gaps", async () => {
  await showScreen(1);
  expect(screen.getByText("Du 7 au 13 décembre 2026")).toBeVisible();
  expect(screen.getByRole("header", { name: "Fréquence cardiaque" })).toBeVisible();
  expect(screen.getByRole("header", { name: "Fréquence respiratoire" })).toBeVisible();
  expect(screen.getByRole("header", { name: "Saturation en oxygène" })).toBeVisible();
  expect(screen.getByRole("header", { name: "Température au poignet" })).toBeVisible();
  expect(
    screen.getByRole("header", { name: "Variabilité de la fréquence cardiaque" }),
  ).toBeVisible();
  expect(screen.getByText("SpO₂ en pourcentage")).toBeVisible();
  expect(screen.getByText("SDNN en millisecondes")).toBeVisible();
  expect(screen.getByText(/référence simulée identique pour les sept nuits/)).toBeVisible();
  expect(screen.getByText("Battements par minute")).toBeVisible();
  expect(screen.getByText("Respirations par minute")).toBeVisible();
  expect(screen.getAllByLabelText(/^Nuit du /)).toHaveLength(35);
  expect(
    screen.getByLabelText("Nuit du 6 au 7 décembre, fréquence cardiaque, 58 battements par minute"),
  ).toBeVisible();
  expect(
    screen.getByLabelText("Nuit du 8 au 9 décembre, fréquence cardiaque, aucune mesure"),
  ).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 8 au 9 décembre, fréquence respiratoire, 14,5 respirations par minute",
    ),
  ).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 10 au 11 décembre, fréquence cardiaque, 63 battements par minute",
    ),
  ).toBeVisible();
  expect(
    screen.getByLabelText("Nuit du 10 au 11 décembre, fréquence respiratoire, aucune mesure"),
  ).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 12 au 13 décembre, fréquence respiratoire, 15 respirations par minute",
    ),
  ).toBeVisible();
  expect(
    screen.getByLabelText("Nuit du 7 au 8 décembre, saturation en oxygène, aucune mesure"),
  ).toBeVisible();
  expect(
    screen.getByLabelText("Nuit du 9 au 10 décembre, température au poignet, aucune mesure"),
  ).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 11 au 12 décembre, variabilité de la fréquence cardiaque, aucune mesure",
    ),
  ).toBeVisible();
  expect(screen.getAllByText("—")).toHaveLength(5);
  expect(screen.getByText("14,5")).toBeVisible();
});

test.each([
  [320, 1],
  [375, 2.5],
  [320, 2.5],
])(
  "dated rows preserve units and gaps at %i pt with font scaling of %f",
  async (width, fontScale) => {
    await showScreen(fontScale, width);
    expect(screen.getByText("−0,2 °C")).toBeVisible();
    expect(screen.getByText("+0,3 °C")).toBeVisible();
    expect(screen.getByText("0 °C")).toBeVisible();
    expect(screen.getByText("96 %")).toBeVisible();
    expect(screen.getByText("48 ms")).toBeVisible();
    expect(screen.getAllByText("9 déc.")).toHaveLength(5);
    expect(screen.getByText("14,5 resp./min")).toBeVisible();
    expect(screen.getByText("63 bpm")).toBeVisible();
    expect(screen.getAllByText("Aucune mesure")).toHaveLength(5);
    expect(
      screen.getByLabelText(
        "Nuit du 8 au 9 décembre, fréquence respiratoire, 14,5 respirations par minute",
      ),
    ).toBeVisible();
  },
);
