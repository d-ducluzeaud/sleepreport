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
