import { expect, test } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { RateChart } from "./rate-chart";

test("invalid readings never reach the graph or replace missing or explicit zero measurements", async () => {
  await render(
    <RateChart
      metric="heartBpm"
      readings={{
        7: Number.NaN,
        8: Number.POSITIVE_INFINITY,
        9: -4,
        10: null,
        11: 0,
        12: 55,
        13: 62,
      }}
    />,
  );
  expect(screen.getAllByLabelText(/mesure invalide$/)).toHaveLength(3);
  expect(screen.getAllByText("N/D")).toHaveLength(3);
  expect(screen.queryByText(/NaN|Infinity|-4/)).toBeNull();
  expect(
    screen.getByLabelText("Nuit du 9 au 10 décembre, fréquence cardiaque, aucune mesure"),
  ).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 10 au 11 décembre, fréquence cardiaque, 0 battements par minute",
    ),
  ).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 11 au 12 décembre, fréquence cardiaque, 55 battements par minute",
    ),
  ).toBeVisible();
});

test("an entirely missing series retains every date in large text without inventing a zero", async () => {
  await render(
    <RateChart
      stacked
      metric="breathsPerMinute"
      readings={{ 7: null, 8: null, 9: null, 10: null, 11: null, 12: null, 13: null }}
    />,
  );
  expect(screen.getAllByText("Aucune mesure")).toHaveLength(7);
  expect(screen.getByText("7 déc.")).toBeVisible();
  expect(screen.getByText("13 déc.")).toBeVisible();
  expect(screen.queryByText("0 resp./min")).toBeNull();
});

test("SpO₂ retains both percentage boundaries and rejects out-of-range readings", async () => {
  await render(
    <RateChart
      stacked
      metric="spo2Percent"
      readings={{ 7: -0.1, 8: 0, 9: null, 10: 98.5, 11: 100, 12: 100.1, 13: Number.NaN }}
    />,
  );
  expect(screen.getAllByText("Mesure invalide")).toHaveLength(3);
  expect(screen.getByText("0 %")).toBeVisible();
  expect(screen.getByText("Aucune mesure")).toBeVisible();
  expect(screen.getByText("98,5 %")).toBeVisible();
  expect(screen.getByText("100 %")).toBeVisible();
  expect(
    screen.getByLabelText("Nuit du 10 au 11 décembre, saturation en oxygène, 100 pour cent"),
  ).toBeVisible();
});

test("SDNN uses milliseconds and never treats a negative duration as a signed delta", async () => {
  await render(
    <RateChart
      metric="sdnnMs"
      readings={{ 7: -1, 8: 0, 9: null, 10: 48, 11: 42, 12: 51, 13: 45 }}
    />,
  );
  expect(screen.getByText("N/D")).toBeVisible();
  expect(screen.getByText("0")).toBeVisible();
  expect(screen.getByText("—")).toBeVisible();
  expect(
    screen.getByLabelText(
      "Nuit du 9 au 10 décembre, variabilité de la fréquence cardiaque, SDNN, 48 millisecondes",
    ),
  ).toBeVisible();
});

test.each([true, false])(
  "wrist temperature preserves signs, zero and gaps with stacked=%s",
  async (stacked) => {
    await render(
      <RateChart
        stacked={stacked}
        metric="wristDeltaC"
        readings={{
          7: -0.2,
          8: 0,
          9: null,
          10: 0.3,
          11: Number.NEGATIVE_INFINITY,
          12: 0.1,
          13: -2,
        }}
      />,
    );
    expect(screen.getByText(/Écart en °C par rapport à une référence simulée/)).toBeVisible();
    expect(
      screen.getByLabelText(/moins 2 degrés Celsius par rapport à la référence simulée/),
    ).toBeVisible();
    expect(screen.getByText(stacked ? "−0,2 °C" : "−0,2")).toBeVisible();
    expect(screen.getByText(stacked ? "0 °C" : "0")).toBeVisible();
    expect(screen.getByText(stacked ? "+0,3 °C" : "+0,3")).toBeVisible();
    expect(screen.getByText(stacked ? "Mesure invalide" : "N/D")).toBeVisible();
    expect(screen.getByText(stacked ? "Aucune mesure" : "—")).toBeVisible();
    expect(
      screen.getByLabelText(
        "Nuit du 6 au 7 décembre, température au poignet, moins 0,2 degré Celsius par rapport à la référence simulée",
      ),
    ).toBeVisible();
    expect(
      screen.getByLabelText(/plus 0,3 degré Celsius par rapport à la référence simulée/),
    ).toBeVisible();
  },
);
