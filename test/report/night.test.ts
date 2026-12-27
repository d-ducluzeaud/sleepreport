import "./consultation-sleep.test.ts";
import "./consultation.test.ts";
import "./history.test.ts";
import "./trends.test.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeNight } from "../../src/features/report/model/night.ts";
import { presentNight } from "../../src/features/report/ui/night.ts";
import { cases } from "./night-cases.ts";
import { sleepCases, tickCases } from "./presentation-cases.ts";

for (const { name, window, samples, expected } of cases) {
  test(name, () => assert.deepEqual(summarizeNight(window, samples), expected));
}

const minute = 60_000;
const startMs = Date.parse("2026-12-12T22:12:00Z");
function windowAt(minutes: number, start = startMs) {
  return { startMs: start, endMs: start + minutes * minute, timeZone: "Europe/Paris" } as const;
}

test("complete Paris presentation keeps the timeline, stage totals and sleep bounds distinct", () => {
  const window = windowAt(472);
  const stages = [
    ["awake", 0, 1, "23:12 – 23:13", { text: "1 min", spoken: "1 minute" }],
    ["core", 1, 248, "23:13 – 03:20", { text: "4 h 07", spoken: "4 heures 7 minutes" }],
    ["deep", 248, 354, "03:20 – 05:06", { text: "1 h 46", spoken: "1 heure 46 minutes" }],
    ["rem", 354, 449, "05:06 – 06:41", { text: "1 h 35", spoken: "1 heure 35 minutes" }],
    ["awake", 449, 472, "06:41 – 07:04", { text: "23 min", spoken: "23 minutes" }],
  ] as const;
  const samples = stages.map(([stage, start, end]) => ({
    stage,
    startMs: startMs + start * minute,
    endMs: startMs + end * minute,
  }));
  assert.deepEqual(presentNight(window, summarizeNight(window, samples)), {
    status: "ready",
    report: {
      status: "complete",
      title: "Nuit du 12 au 13 décembre",
      date: "12 – 13 décembre 2026 · Paris",
      start: "23:12",
      end: "07:04",
      midnightPosition: 48 / 472,
      total: {
        text: "7 h 28",
        spoken: "7 heures 28 minutes de sommeil enregistré",
        parts: { hours: "7", minutes: "28" },
      },
      observed: { text: "7 h 52", spoken: "7 heures 52 minutes" },
      sleep: { onset: "23:13", wake: "06:41" },
      phases: {
        light: { text: "4 h 07", spoken: "4 heures 7 minutes" },
        deep: { text: "1 h 46", spoken: "1 heure 46 minutes" },
        rem: { text: "1 h 35", spoken: "1 heure 35 minutes" },
        awake: { text: "24 min", spoken: "24 minutes" },
      },
      ticks: [
        { label: "02:00", position: 168 / 472 },
        { label: "05:00", position: 348 / 472 },
      ],
      periods: stages.map(([stage, start, end, range, duration]) => ({
        startMs: startMs + start * minute,
        phase: stage === "core" ? "light" : stage,
        weight: (end - start) * minute,
        range,
        duration,
      })),
    },
  });
});

test("incomplete reports never turn missing or unknown durations into wakefulness", () => {
  const window = windowAt(30);
  const samples = [
    { startMs, endMs: startMs + 10 * minute, stage: "awake" },
    { startMs: startMs + 20 * minute, endMs: window.endMs, stage: "other" },
  ];
  assert.deepEqual(presentNight(window, summarizeNight(window, samples)), {
    status: "ready",
    report: {
      status: "incomplete",
      title: "Nuit du 12 décembre",
      date: "12 décembre 2026 · Paris",
      start: "23:12",
      end: "23:42",
      midnightPosition: null,
      unknown: { text: "10 min", spoken: "10 minutes" },
      missing: { text: "10 min", spoken: "10 minutes" },
      phases: {
        light: null,
        deep: null,
        rem: null,
        awake: { text: "10 min", spoken: "10 minutes" },
      },
      ticks: [],
      periods: [
        {
          startMs,
          phase: "awake",
          weight: 10 * minute,
          range: "23:12 – 23:22",
          duration: { text: "10 min", spoken: "10 minutes" },
        },
        {
          startMs: startMs + 10 * minute,
          phase: "missing",
          weight: 10 * minute,
          range: "23:22 – 23:32",
          duration: { text: "10 min", spoken: "10 minutes" },
        },
        {
          startMs: startMs + 20 * minute,
          phase: "unknown",
          weight: 10 * minute,
          range: "23:32 – 23:42",
          duration: { text: "10 min", spoken: "10 minutes" },
        },
      ],
    },
  });
  assert.deepEqual(presentNight(window, summarizeNight(window, [])), { status: "empty" });
  assert.deepEqual(
    presentNight(window, summarizeNight(window, [{ startMs, endMs: startMs, stage: "core" }])),
    { status: "conflict" },
  );
});

for (const [start, minutes, title, date] of [
  [
    "2026-12-31T22:30:00Z",
    60,
    "Nuit du 31 décembre 2026 au 1 janvier 2027",
    "31 décembre 2026 – 1 janvier 2027 · Paris",
  ],
  [
    "2026-09-30T21:30:00Z",
    60,
    "Nuit du 30 septembre au 1 octobre",
    "30 septembre – 1 octobre 2026 · Paris",
  ],
  ["2026-10-24T23:30:00Z", 180, "Nuit du 25 octobre", "25 octobre 2026 · Paris"],
] as const) {
  test(`uses local calendar boundaries starting at ${start}`, () => {
    const window = windowAt(minutes, Date.parse(start));
    const state = presentNight(window, summarizeNight(window, [{ ...window, stage: "awake" }]));
    assert.equal(state.status, "ready");
    assert.equal(state.report.status, "complete");
    assert.equal(state.report.title, title);
    assert.equal(state.report.date, date);
    assert.equal(state.report.sleep, null);
    assert.deepEqual(state.report.phases.light, { text: "0 min", spoken: "0 minute" });
    assert.equal(state.report.phases.awake.text, `${minutes / 60} h 00`);
    if (minutes === 180) assert.deepEqual(state.report.ticks, [{ label: "02:00", position: 0.5 }]);
  });
}

for (const { minutes, expected } of tickCases) {
  test(`places whole-hour labels in a ${minutes}-minute window`, () => {
    const window = windowAt(minutes, Date.parse("2026-12-13T00:00:00Z"));
    const state = presentNight(window, summarizeNight(window, [{ ...window, stage: "core" }]));
    assert.equal(state.status, "ready");
    assert.deepEqual(state.report.ticks, expected);
  });
}

test("a one-millisecond gap still has an explicit non-zero label", () => {
  const window = windowAt(1);
  const summary = summarizeNight(window, [{ ...window, endMs: window.endMs - 1, stage: "deep" }]);
  assert.equal(summary.status, "incomplete");
  const state = presentNight(window, summary);
  assert.equal(state.status, "ready");
  assert.equal(state.report.status, "incomplete");
  assert.deepEqual(state.report.missing, { text: "< 1 min", spoken: "moins d’une minute" });
  assert.equal(state.report.unknown, null);
  assert.throws(() => presentNight(window, { ...summary, periods: [] }), /Missing observation/);
});

for (const [asleepMs, text, spoken] of sleepCases) {
  test(`formats ${asleepMs} ms of sleep in a complete night`, () => {
    const window = windowAt(123);
    const endMs = startMs + asleepMs;
    const samples = [{ startMs: endMs, endMs: window.endMs, stage: "awake" }];
    if (asleepMs) samples.unshift({ startMs, endMs, stage: "deep" });
    const state = presentNight(window, summarizeNight(window, samples));
    assert.equal(state.status, "ready");
    assert.equal(state.report.status, "complete");
    assert.equal(state.report.total.text, text);
    assert.equal(state.report.total.spoken, `${spoken} de sommeil enregistré`);
    assert.equal(state.report.total.parts === null, text === "< 1 min");
  });
}

for (const [start, minutes, expected] of [
  ["2026-03-28T22:00:00Z", 420, 1 / 7],
  ["2026-10-24T21:00:00Z", 540, 1 / 9],
  ["2026-12-12T22:00:00Z", 60, null],
  ["2026-12-12T23:00:00Z", 480, null],
  ["2026-12-12T22:59:59.999Z", 1, 1 / minute],
  ["2026-12-12T22:59:00.001Z", 1, 59999 / minute],
] as const) {
  test(`marks the Paris date change inside a window starting at ${start}`, () => {
    const window = windowAt(minutes, Date.parse(start));
    const state = presentNight(window, summarizeNight(window, [{ ...window, stage: "deep" }]));
    assert.equal(state.status, "ready");
    assert.equal(state.report.midnightPosition, expected);
  });
}

for (const [start, ticks] of [
  ["2026-12-12T22:00:00Z", [{ label: "01:00", position: 2 / 3 }]],
  ["2026-10-24T23:00:00Z", [{ label: "02:00", position: 1 / 3 }]],
  ["2026-10-24T22:00:00Z", [{ label: "01:00", position: 1 / 3 }]],
  ["2026-10-25T00:00:00Z", [{ label: "03:00", position: 2 / 3 }]],
] as const) {
  test(`avoids duplicate hour labels from ${start}`, () => {
    const window = windowAt(180, Date.parse(start));
    const state = presentNight(window, summarizeNight(window, [{ ...window, stage: "core" }]));
    assert.equal(state.status, "ready");
    assert.deepEqual(state.report.ticks, ticks);
  });
}

for (const [date, change] of [
  ["2026-03-29", "Passage à l’heure d’été, de 2 h à 3 h."],
  ["2026-10-25", "Passage à l’heure d’hiver, de 3 h à 2 h."],
  ["2026-10-26", undefined],
] as const) {
  test(`marks only the period ending at the Paris clock change on ${date}`, () => {
    const boundary = Date.parse(`${date}T01:00:00Z`);
    // The first period crosses UTC midnight without a change of Paris offset.
    const window = windowAt(180, boundary - 120 * minute);
    const samples = [
      { startMs: window.startMs, endMs: boundary - 1, stage: "core" },
      { startMs: boundary - 1, endMs: boundary, stage: "awake" },
      { startMs: boundary, endMs: window.endMs, stage: "deep" },
    ];
    const state = presentNight(window, summarizeNight(window, samples));
    assert.equal(state.status, "ready");
    assert.deepEqual(
      state.report.periods.map((period) => period.clockChange),
      [undefined, change, undefined],
    );
  });
}
