import type { summarizeNight } from "../../src/features/report/model/night.ts";

type Case = {
  name: string;
  window: Parameters<typeof summarizeNight>[0];
  samples: Parameters<typeof summarizeNight>[1];
  expected: ReturnType<typeof summarizeNight>;
};

const interval = (startMs: number, endMs: number) => ({ startMs, endMs });
const sample = <T extends string>(startMs: number, endMs: number, stage: T) => ({
  startMs,
  endMs,
  stage,
});
const window = interval(0, 10);

export const cases: Case[] = [
  {
    name: "clips both edges, sorts a copy and counts each millisecond only once",
    window,
    samples: Object.freeze([
      sample(9, 15, "awake"),
      sample(3, 7, "deep"),
      sample(6, 9, "deep"),
      sample(1, 3, "core"),
      sample(-2, 1, "awake"),
      sample(5, 6, "deep"),
      sample(1, 3, "core"),
      sample(10, 15, "rem"),
      sample(-2, 0, "core"),
    ]),
    expected: {
      status: "complete",
      observedMs: 10,
      asleepMs: 8,
      periods: [
        sample(0, 1, "awake"),
        sample(1, 3, "core"),
        sample(3, 9, "deep"),
        sample(9, 10, "awake"),
      ],
      stageMs: { awake: 2, core: 2, deep: 6, rem: 0 },
      sleep: interval(1, 9),
    },
  },
  {
    name: "keeps sleep endpoints across a wake and a nested final period",
    window,
    samples: [
      sample(-1, 4, "rem"),
      sample(4, 5, "awake"),
      sample(5, 13, "core"),
      sample(6, 7, "core"),
    ],
    expected: {
      status: "complete",
      observedMs: 10,
      asleepMs: 9,
      periods: [sample(0, 4, "rem"), sample(4, 5, "awake"), sample(5, 10, "core")],
      stageMs: { awake: 1, core: 5, deep: 0, rem: 4 },
      sleep: window,
    },
  },
  {
    name: "an entirely awake window has no sleep endpoints",
    window,
    samples: [sample(0, 10, "awake")],
    expected: {
      status: "complete",
      observedMs: 10,
      asleepMs: 0,
      periods: [sample(0, 10, "awake")],
      stageMs: { awake: 10, core: 0, deep: 0, rem: 0 },
      sleep: null,
    },
  },

  {
    name: "joins touching observations of one stage but keeps a gap between equal stages",
    window,
    samples: [sample(0, 3, "core"), sample(3, 5, "core"), sample(6, 10, "core")],
    expected: {
      status: "incomplete",
      stageMs: { awake: 0, core: 9, deep: 0, rem: 0 },
      unknownMs: 0,
      missingMs: 1,
      periods: [sample(0, 5, "core"), sample(5, 6, "missing"), sample(6, 10, "core")],
    },
  },
  { name: "no samples", window, samples: [], expected: { status: "empty" } },
  {
    name: "nothing inside the half-open window",
    window,
    samples: [sample(-2, 0, "core"), sample(10, 12, "awake")],
    expected: { status: "empty" },
  },
  {
    name: "reports leading, internal and trailing gaps separately from awake and unknown time",
    window,
    samples: [
      sample(1, 2, "awake"),
      sample(3, 5, "core"),
      sample(5, 9, "unspecified"),
      sample(6, 7, "unspecified"),
    ],
    expected: {
      status: "incomplete",
      periods: [
        sample(0, 1, "missing"),
        sample(1, 2, "awake"),
        sample(2, 3, "missing"),
        sample(3, 5, "core"),
        sample(5, 9, "unknown"),
        sample(9, 10, "missing"),
      ],
      stageMs: { awake: 1, core: 2, deep: 0, rem: 0 },
      unknownMs: 4,
      missingMs: 3,
    },
  },
  {
    name: "does not report global totals or endpoints when only the last millisecond is missing",
    window,
    samples: [sample(0, 9, "core")],
    expected: {
      status: "incomplete",
      periods: [sample(0, 9, "core"), sample(9, 10, "missing")],
      stageMs: { awake: 0, core: 9, deep: 0, rem: 0 },
      unknownMs: 0,
      missingMs: 1,
    },
  },
  {
    name: "a leading gap alone prevents a complete night",
    window,
    samples: [sample(1, 10, "deep")],
    expected: {
      status: "incomplete",
      periods: [sample(0, 1, "missing"), sample(1, 10, "deep")],
      stageMs: { awake: 0, core: 0, deep: 9, rem: 0 },
      unknownMs: 0,
      missingMs: 1,
    },
  },
  {
    name: "an unknown phase alone is incomplete",
    window,
    samples: [sample(0, 10, "other")],
    expected: {
      status: "incomplete",
      periods: [sample(0, 10, "unknown")],
      stageMs: { awake: 0, core: 0, deep: 0, rem: 0 },
      unknownMs: 10,
      missingMs: 0,
    },
  },
  {
    name: "a single internal gap alone prevents a complete night",
    window,
    samples: [sample(0, 2, "rem"), sample(3, 10, "rem")],
    expected: {
      status: "incomplete",
      periods: [sample(0, 2, "rem"), sample(2, 3, "missing"), sample(3, 10, "rem")],
      stageMs: { awake: 0, core: 0, deep: 0, rem: 9 },
      unknownMs: 0,
      missingMs: 1,
    },
  },
  {
    name: "a conflict inside a longer period invalidates the night despite gaps",
    window,
    samples: [sample(2, 9, "deep"), sample(3, 4, "deep"), sample(5, 6, "core")],
    expected: { status: "inconsistent" },
  },
  {
    name: "a single millisecond of overlap between sleep and wake invalidates the night",
    window,
    samples: [sample(0, 3, "awake"), sample(2, 10, "rem")],
    expected: { status: "inconsistent" },
  },
];

const dateLimit = 8_640_000_000_000_000;

for (const startMs of [-dateLimit, dateLimit - 1]) {
  const edge = interval(startMs, startMs + 1);
  cases.push({
    name: `preserves a millisecond at the UTC date boundary ${startMs}`,
    window: edge,
    samples: [{ ...edge, stage: "deep" }],
    expected: {
      status: "complete",
      observedMs: 1,
      asleepMs: 1,
      periods: [{ ...edge, stage: "deep" }],
      stageMs: { awake: 0, core: 0, deep: 1, rem: 0 },
      sleep: edge,
    },
  });
}

for (const invalid of [
  interval(0, 0),
  interval(2, 1),
  interval(NaN, 1),
  interval(0, NaN),
  interval(-Infinity, 0),
  interval(0, Infinity),
  interval(0.5, 2),
  interval(0.5, 2.5),
  interval(Number.EPSILON, 10),
  interval(-10, Number.EPSILON),
  interval(0, 2.5),
  interval(-dateLimit - 1, 0),
  interval(0, dateLimit + 1),
  interval(-dateLimit, dateLimit),
]) {
  const label = `[${invalid.startMs}, ${invalid.endMs})`;
  cases.push(
    {
      name: `rejects invalid window ${label} even with no samples`,
      window: invalid,
      samples: [],
      expected: { status: "inconsistent" },
    },
    {
      name: `rejects invalid sample ${label} before clipping`,
      window,
      samples: [{ ...invalid, stage: "awake" }],
      expected: { status: "inconsistent" },
    },
  );
}
