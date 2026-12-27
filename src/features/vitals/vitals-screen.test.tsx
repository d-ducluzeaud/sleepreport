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

function showScreen(fontScale: number) {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 375, height: 667, fontScale, scale: 2 });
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
  expect(screen.getByText("Battements par minute")).toBeVisible();
  expect(screen.getByText("Respirations par minute")).toBeVisible();
  expect(screen.getAllByLabelText(/^Nuit du /)).toHaveLength(14);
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
  expect(screen.getAllByText("—")).toHaveLength(2);
  expect(screen.getByText("14,5")).toBeVisible();
});

test("large text switches to dated rows with units and an explicit gap", async () => {
  await showScreen(2.5);
  expect(screen.getAllByText("9 déc.")).toHaveLength(2);
  expect(screen.getByText("14,5 resp./min")).toBeVisible();
  expect(screen.getByText("63 bpm")).toBeVisible();
  expect(screen.getAllByText("Aucune mesure")).toHaveLength(2);
  expect(
    screen.getByLabelText(
      "Nuit du 8 au 9 décembre, fréquence respiratoire, 14,5 respirations par minute",
    ),
  ).toBeVisible();
});
