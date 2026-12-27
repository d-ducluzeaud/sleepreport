import assert from "node:assert/strict";
import { test } from "node:test";
import {
  choices,
  disclaimer,
  period,
  present,
  makeConsultation,
  type Metric,
} from "../../src/features/vitals/model/consultation.ts";

function rowsForWeek() {
  return [7, 8, 9, 10, 11, 12, 13].map((day) => ({
    date: `2026-12-${String(day).padStart(2, "0")}`,
    sleep: "7 h 30",
    awake: "15 min",
    onset: `${day - 1} déc. 23:00`,
    wake: `${day} déc. 06:45`,
  }));
}

function week(nights = rowsForWeek()) {
  return {
    period: "7 jours",
    complete: 7,
    total: 7,
    sleep: "7 h 30",
    awake: "15 min",
    nights,
    months: [],
  } as const;
}

test("a sleep-only snapshot retains only the five sleep fields, detached from the source", () => {
  const nights = rowsForWeek().map((row) => ({ ...row, raw: "synthetic-marker", heartBpm: 99 }));
  const report = makeConsultation(week(nights), new Set());
  for (const night of nights) night.sleep = "changed";
  assert.deepEqual(report, { ...week(), series: [] });
});

const expected = [
  {
    id: "heartBpm",
    title: "Fréquence cardiaque",
    unit: "Battements par minute",
    short: "bpm",
    color: "#ffb2a1",
    values: ["58", "55", "—", "61", "63", "56", "59"],
    spoken: [
      "58 battements par minute",
      "55 battements par minute",
      "aucune mesure",
      "61 battements par minute",
      "63 battements par minute",
      "56 battements par minute",
      "59 battements par minute",
    ],
    count: 6,
  },
  {
    id: "breathsPerMinute",
    title: "Fréquence respiratoire",
    unit: "Respirations par minute",
    short: "resp./min",
    color: "#94dffe",
    values: ["16", "15", "14,5", "17", "—", "13", "15"],
    spoken: [
      "16 respirations par minute",
      "15 respirations par minute",
      "14,5 respirations par minute",
      "17 respirations par minute",
      "aucune mesure",
      "13 respirations par minute",
      "15 respirations par minute",
    ],
    count: 6,
  },
  {
    id: "spo2Percent",
    title: "Saturation en oxygène",
    unit: "SpO₂ en pourcentage",
    short: "%",
    color: "#7ce6ce",
    values: ["98", "—", "97", "98", "96", "97", "98"],
    spoken: [
      "98 pour cent",
      "aucune mesure",
      "97 pour cent",
      "98 pour cent",
      "96 pour cent",
      "97 pour cent",
      "98 pour cent",
    ],
    count: 6,
  },
  {
    id: "wristDeltaC",
    title: "Température au poignet",
    unit: "Écart en °C par rapport à une référence simulée identique pour les sept nuits.",
    short: "°C",
    color: "#ffd294",
    values: ["−0,2", "0", "+0,1", "—", "+0,3", "−0,1", "+0,2"],
    spoken: [
      "moins 0,2 degré Celsius par rapport à la référence simulée",
      "0 degré Celsius par rapport à la référence simulée",
      "plus 0,1 degré Celsius par rapport à la référence simulée",
      "aucune mesure",
      "plus 0,3 degré Celsius par rapport à la référence simulée",
      "moins 0,1 degré Celsius par rapport à la référence simulée",
      "plus 0,2 degré Celsius par rapport à la référence simulée",
    ],
    count: 6,
  },
  {
    id: "sdnnMs",
    title: "Variabilité de la fréquence cardiaque",
    unit: "SDNN en millisecondes",
    short: "ms",
    color: "#b9afff",
    values: ["48", "52", "46", "44", "51", "—", "49"],
    spoken: [
      "SDNN, 48 millisecondes",
      "SDNN, 52 millisecondes",
      "SDNN, 46 millisecondes",
      "SDNN, 44 millisecondes",
      "SDNN, 51 millisecondes",
      "aucune mesure",
      "SDNN, 49 millisecondes",
    ],
    count: 6,
  },
] as const;

test("all 32 choices project just the selected series in chart order with independent gaps", () => {
  for (let mask = 0; mask < 32; mask++) {
    const series = expected.filter((_, index) => (mask & (1 << index)) !== 0);
    const selected = new Set<Metric>(series.map(({ id }) => id).reverse());
    const report = makeConsultation(week(), selected);
    selected.clear();
    assert.deepEqual(report, { ...week(), series });
  }
});

test("rejects incomplete, extra, sparse, reordered, duplicate or wrong-period wake dates without echoing input", () => {
  const sparse = rowsForWeek().slice(0, 6);
  sparse.length = 7;
  const nights = rowsForWeek();
  for (const rows of [
    nights.slice(1),
    [...nights, ...nights],
    sparse,
    nights.toReversed(),
    nights.with(2, { ...nights[2]!, date: "2026-12-10" }),
    nights.with(0, { ...nights[0]!, date: "synthetic-marker" }),
    nights.with(6, { ...nights[6]!, date: "2025-12-13" }),
  ]) {
    assert.throws(() => makeConsultation(week(rows), new Set()), {
      message: "Unexpected consultation dates",
    });
  }
});

test("selection ignores unknown keys and prototype names, including when mixed with known ones", () => {
  const selected = new Set<Metric>(["sdnnMs"]);
  const external: Set<string> = selected;
  external.add("unknown");
  external.add("constructor");
  external.add("__proto__");
  assert.deepEqual(makeConsultation(week(), selected).series, [expected[4]]);
});

test("the picker describes the fixed synthetic week without including samples", () => {
  assert.equal(period, "Du 7 au 13 décembre 2026");
  assert.equal(disclaimer, "Données simulées. Ce relevé ne permet pas de poser un diagnostic.");
  assert.deepEqual(
    choices,
    expected.map(({ id, title, unit, short, color }) => ({ id, title, unit, short, color })),
  );
});

test("missing and invalid measurements never become real samples", () => {
  assert.deepEqual(present(null, "heartBpm"), {
    text: "—",
    invalid: false,
    spoken: "aucune mesure",
    value: null,
  });
  for (const [value, id] of [
    [NaN, "wristDeltaC"],
    [Infinity, "heartBpm"],
    [-1, "sdnnMs"],
    [-1, "heartBpm"],
    [-0.1, "spo2Percent"],
    [100.1, "spo2Percent"],
  ] as const) {
    assert.deepEqual(present(value, id), {
      text: "N/D",
      invalid: true,
      spoken: "mesure invalide",
      value: null,
    });
  }
});

test("units, decimals, signs and zero are preserved visually and when spoken", () => {
  for (const [value, id, text, spoken] of [
    [0, "spo2Percent", "0", "0 pour cent"],
    [100, "spo2Percent", "100", "100 pour cent"],
    [120, "heartBpm", "120", "120 battements par minute"],
    [14.5, "breathsPerMinute", "14,5", "14,5 respirations par minute"],
    [0, "sdnnMs", "0", "SDNN, 0 millisecondes"],
    [-2, "wristDeltaC", "−2", "moins 2 degrés Celsius par rapport à la référence simulée"],
    [0, "wristDeltaC", "0", "0 degré Celsius par rapport à la référence simulée"],
    [0.2, "wristDeltaC", "+0,2", "plus 0,2 degré Celsius par rapport à la référence simulée"],
  ] as const) {
    assert.deepEqual(present(value, id), { text, invalid: false, spoken, value });
  }
});

test("a non-text sleep field cannot carry an object into the report", () => {
  for (const key of ["sleep", "awake", "onset", "wake"]) {
    const nights = rowsForWeek();
    Object.assign(nights[3]!, { [key]: { raw: "synthetic-marker" } });
    assert.throws(() => makeConsultation(week(nights), new Set()), {
      message: "Invalid consultation row",
    });
  }
});
