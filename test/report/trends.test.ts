import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeNight } from "../../src/features/report/model/night.ts";
import {
  createTrendSummarizer,
  observationDate,
  summarizeTrends,
} from "../../src/features/report/model/trends.ts";

const week = { kind: "week", anchor: "2027-01-03" } as const;
function record(endMs: number, ...stages: string[]) {
  const startMs = endMs - 10;
  const window = { startMs, endMs, timeZone: "Europe/Paris" } as const;
  const samples = stages.map((stage, i) => ({
    stage,
    startMs: startMs + i,
    endMs: i === stages.length - 1 ? endMs : startMs + i + 1,
  }));
  return { window, night: summarizeNight(window, samples) };
}
const end = Date.parse("2026-12-31T23:00Z");
const day = 86_400_000;

test("each load indexes its own nights once and validates every requested period", () => {
  const entries = [record(end, "core")];
  const asleep = createTrendSummarizer(entries);
  assert.equal(asleep(week).mean?.asleepMs, 10);
  entries[0] = record(end, "awake");
  const awake = createTrendSummarizer(entries);
  assert.equal(awake(week).mean?.asleepMs, 0);
  assert.throws(() => asleep({ ...week, anchor: "2027-02-29" }), /Invalid calendar day/);
  assert.equal(asleep({ kind: "months", months: 1, anchor: week.anchor }).mean?.asleepMs, 10);
  assert.equal(asleep({ kind: "months", months: 1, anchor: "2026-12-31" }).mean, null);
});

test("the Paris date of the end instant determines inclusion, status and the denominator", () => {
  const first = record(end - 4 * day, "core", "rem", "awake", "deep");
  const middle = record(end, "awake");
  const last = record(end + 2 * day, "rem");
  const conflict = record(end - 2 * day, "deep");
  conflict.night = summarizeNight(conflict.window, [
    { ...conflict.window, stage: "deep" },
    { ...conflict.window, stage: "core" },
  ]);
  const entries = Object.freeze([
    last,
    record(end + 3 * day, "rem"),
    record(end - 3 * day),
    middle,
    conflict,
    first,
    record(end + day, "core", "unknown"),
    record(end - 5 * day, "core"),
  ]);
  const before = structuredClone(entries);
  assert.deepEqual(summarizeTrends(week, entries), {
    days: [
      {
        date: "2026-12-28",
        status: "complete",
        asleepMs: 9,
        stageMs: { core: 1, rem: 1, awake: 1, deep: 7 },
      },
      { date: "2026-12-29", status: "empty" },
      { date: "2026-12-30", status: "conflict" },
      { date: "2026-12-31", status: "absent" },
      {
        date: "2027-01-01",
        status: "complete",
        asleepMs: 0,
        stageMs: { core: 0, rem: 0, awake: 10, deep: 0 },
      },
      { date: "2027-01-02", status: "incomplete" },
      {
        date: "2027-01-03",
        status: "complete",
        asleepMs: 10,
        stageMs: { core: 0, rem: 10, awake: 0, deep: 0 },
      },
    ],
    completeNights: 3,
    total: { asleepMs: 19, stageMs: { core: 1, rem: 11, awake: 11, deep: 7 } },
    mean: { asleepMs: 19 / 3, stageMs: { core: 1 / 3, rem: 11 / 3, awake: 11 / 3, deep: 7 / 3 } },
  });
  assert.deepEqual(entries, before);
});

for (const [months, anchor, start, finish, length] of [
  [1, "2024-02-14", "2024-02-01", "2024-02-29", 29],
  [3, "2026-01-31", "2025-11-01", "2026-01-31", 92],
  [6, "2026-08-31", "2026-03-01", "2026-08-31", 184],
  [12, "2024-12-31", "2024-01-01", "2024-12-31", 366],
] as const) {
  test(`includes the full ${months} months anchored on ${anchor}`, () => {
    const result = summarizeTrends({ kind: "months", months, anchor }, []);
    assert.equal(result.days.length, length);
    assert.equal(result.days[0]?.date, start);
    assert.equal(result.days.at(-1)?.date, finish);
    assert.equal(result.completeNights, 0);
    assert.equal(result.total, null);
    assert.equal(result.mean, null);
  });
}

test("inclusive custom bounds, touching windows and a Paris summer midnight", () => {
  const midnight = Date.parse("2026-07-01T22:00Z");
  const nights = [record(midnight, "core"), record(midnight - 10, "rem")];
  const period = { kind: "custom", start: "2026-07-01", end: "2026-07-02" } as const;
  assert.equal(summarizeTrends(period, nights).total?.asleepMs, 20);
  assert.equal(summarizeTrends({ ...period, start: period.end }, nights).mean?.stageMs.core, 10);
  assert.equal(
    summarizeTrends({ ...period, start: "2024-01-01", end: "2024-12-31" }, []).days.length,
    366,
  );
});

test("rejects malformed, impossible, reversed or oversized periods", () => {
  for (const anchor of [
    "2024-04-31",
    "2024-02",
    "999-01-01",
    "2026-02-29",
    "invalid",
    "+010000-01",
    "2025-01-01T00:00Z",
  ]) {
    assert.throws(() => summarizeTrends({ ...week, anchor }, []), {
      name: "RangeError",
      message: "Invalid calendar day",
    });
  }
  for (const [start, finish] of [
    ["2026-02-02", "2026-02-01"],
    ["2024-01-01", "2025-01-01"],
  ] as const) {
    assert.throws(
      () => summarizeTrends({ kind: "custom", start, end: finish }, []),
      /Invalid date range/,
    );
  }
  assert.throws(
    () => summarizeTrends({ ...week, anchor: "1000-01-06" }, []),
    /Period starts before supported dates/,
  );
  assert.throws(
    () => summarizeTrends({ kind: "custom", start: "0999-12-31", end: "1000-01-01" }, []),
    /Invalid calendar day/,
  );
  assert.equal(
    summarizeTrends({ kind: "months", months: 1, anchor: "1000-01-01" }, []).days.length,
    31,
  );
  assert.equal(summarizeTrends({ ...week, anchor: "1000-01-07" }, []).days[0]?.date, "1000-01-01");
  assert.equal(
    summarizeTrends({ kind: "months", months: 1, anchor: "9999-12-31" }, []).days.at(-1)?.date,
    "9999-12-31",
  );
});

test("validates all windows before limiting the series to the selected days", () => {
  const finalDay = record(Date.parse("9999-12-31T22:59:59.999Z"), "deep");
  assert.equal(summarizeTrends({ ...week, anchor: "9999-12-31" }, [finalDay]).completeNights, 1);
  assert.throws(
    () => summarizeTrends(week, [record(Date.parse("+010000-01-01T00:00Z"))]),
    /Invalid or overlapping observation window/,
  );
  for (const entries of [
    [record(end), record(end + 10)],
    [record(end - 8 * day), record(end - 8 * day + 10)],
    [record(Date.parse("9999-12-31T23:00Z"))],
  ])
    assert.throws(() => summarizeTrends(week, entries), /Invalid or duplicate observation day/);
  assert.throws(
    () => summarizeTrends(week, [record(end), record(end - 1)]),
    /Invalid or overlapping observation window/,
  );
  assert.throws(
    () => summarizeTrends(week, [record(Date.parse("1000-01-01T00:00Z"))]),
    /Invalid or overlapping observation window/,
  );

  for (const [startMs, endMs] of [
    [end, end],
    [end + 1, end],
    [end - 1.5, end],
    [end, end + 1.5],
    [NaN, end],
    [end, Infinity],
  ] as const) {
    const window = { startMs, endMs, timeZone: "Europe/Paris" } as const;
    assert.throws(
      () => summarizeTrends(week, [{ window, night: summarizeNight(window, []) }]),
      RangeError,
    );
  }

  const missing = record(end, "core");
  if (missing.night.status === "complete") missing.night.periods = [];
  assert.throws(
    () => summarizeTrends(week, [missing]),
    /Observation window does not match the night/,
  );
  for (const stage of ["other", "core"]) {
    const entry = record(end, stage);
    for (const change of [{ startMs: end - 11 }, { endMs: end + 1 }]) {
      assert.throws(
        () => summarizeTrends(week, [{ ...entry, window: { ...entry.window, ...change } }]),
        /Observation window does not match the night/,
      );
    }
  }
});

test("rejects unsupported runtime variants without echoing their values", () => {
  const unknown = { ...week };
  Reflect.set(unknown, "kind", "synthetic-marker");
  assert.throws(() => summarizeTrends(unknown, []), { message: "Invalid period" });
  const period = { kind: "months", months: 1, anchor: week.anchor } as const;
  Reflect.set(period, "months", 2);
  assert.throws(() => summarizeTrends(period, []), { message: "Invalid month count" });
  const entry = record(end);
  Reflect.set(entry.window, "timeZone", "UTC");
  assert.throws(() => summarizeTrends(week, [entry]), /Invalid or overlapping observation window/);
});

test("links to a night must use the Paris date of its end, even across a year boundary", () => {
  const night = record(end, "core");
  const valid = { ...night, date: "2027-01-01" };
  assert.deepEqual(summarizeTrends(week, [valid]), summarizeTrends(week, [night]));
  for (const date of ["2026-12-31", ""]) {
    assert.throws(() => summarizeTrends(week, [{ ...night, date }]), {
      name: "RangeError",
      message: /Paris date/,
    });
  }
});

test("an invalid key outside the selection is rejected without disclosing it", () => {
  const entry = record(end - 8 * day, "rem");
  for (const date of ["synthetic-marker", undefined]) {
    Reflect.set(entry, "date", date);
    assert.throws(() => summarizeTrends(week, [entry]), {
      name: "RangeError",
      message: "Observation key does not match the Paris date",
    });
  }
});

test("source windows may start exactly at the lower UTC bound", () => {
  const startMs = Date.parse("1000-01-01T00:00Z");
  const window = { startMs, endMs: startMs + 10, timeZone: "Europe/Paris" } as const;
  assert.equal(observationDate({ window }), "1000-01-01");
  assert.throws(() => observationDate({ window: { ...window, startMs: startMs - 1 } }), {
    name: "RangeError",
    message: "Invalid or overlapping observation window",
  });
});

test("rejects a one-millisecond overlap between nonadjacent entries across Paris midnight", () => {
  const entries = Object.freeze([record(end), record(end - day), record(end - 9)]);
  assert.throws(() => summarizeTrends(week, entries), {
    name: "RangeError",
    message: "Invalid or overlapping observation window",
  });
});
