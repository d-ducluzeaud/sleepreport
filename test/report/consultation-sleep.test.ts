import assert from "node:assert/strict";
import { test } from "node:test";
import { consultationPeriod, periods } from "../../src/domain/consultation/index.ts";
import { readConsultationSleep } from "../../src/features/report/consultation-sleep.ts";
import { choices, makeConsultation } from "../../src/features/vitals/model/consultation.ts";
import { doctorSummary, readingLabel, reportText } from "../../src/features/vitals/report-text.ts";

const minute = 60_000;

function night(date: string, sleep = 450 * minute, awake = 15 * minute) {
  const endMs = Date.parse(date + "T06:45:00+01:00");
  const startMs = endMs - sleep - awake;
  return {
    window: { startMs, endMs, timeZone: "Europe/Paris" } as const,
    async read() {
      return [
        { stage: "core", startMs, endMs: startMs + sleep },
        { stage: "awake", startMs: startMs + sleep, endMs },
      ].filter((s) => s.startMs < s.endMs);
    },
  };
}

test("fixed, inclusive calendar dates cannot widen via a free-form period", () => {
  assert.deepEqual(
    periods.map(({ label, start, end, dates }) => [label, start, end, dates]),
    [
      ["7 jours", "2026-12-07", "2026-12-13", "Du 7 au 13 décembre 2026"],
      ["30 jours", "2026-11-14", "2026-12-13", "Du 14 novembre au 13 décembre 2026"],
      ["6 mois", "2026-07-01", "2026-12-31", "Du 1er juillet au 31 décembre 2026"],
      ["12 mois", "2026-01-01", "2026-12-31", "Du 1er janvier au 31 décembre 2026"],
    ],
  );
  assert.throws(() => Reflect.apply(consultationPeriod, null, ["raw-marker"]), {
    message: "Invalid consultation period",
  });
});

function week() {
  const sources = new Map<string, ReturnType<typeof night>>();
  for (let day = 13; day >= 7; day--) {
    const date = "2026-12-" + String(day).padStart(2, "0");
    sources.set(date, night(date));
  }
  return sources;
}

test("Paris week is ordered and includes only the selected sleep and reading fields", async () => {
  const data = await readConsultationSleep(week);
  assert.ok(data);
  const report = makeConsultation(data, new Set(["heartBpm"]));
  assert.deepEqual(data, {
    period: "7 jours",
    total: 7,
    complete: 7,
    sleep: "7 h 30",
    awake: "15 min",
    months: [],
    nights: Array.from({ length: 7 }, (_, i) => ({
      date: "2026-12-" + String(7 + i).padStart(2, "0"),
      onset: 6 + i + " déc. 23:00",
      wake: 7 + i + " déc. 06:30",
      sleep: "7 h 30",
      awake: "15 min",
    })),
  });
  assert.equal(
    reportText(report),
    [
      "SleepReport · Rapport médecin",
      "Données simulées. Réveils du 7 au 13 décembre 2026, heure de Paris. Les 7 nuits sont complètes. Par nuit complète, on compte en moyenne 7\u00a0h\u00a030 de sommeil et 15\u00a0min d’éveil cumulé pendant l’enregistrement. Ce relevé ne permet pas de poser un diagnostic.",
      "",
      "Du 7 au 13 décembre 2026 · Réveils en heure de Paris",
      "Sommeil · Endormissement → réveil · Durée de sommeil · Éveil cumulé",
      ...Array.from(
        { length: 7 },
        (_, i) => 6 + i + " déc. 23:00 → " + (7 + i) + " déc. 06:30 · 7 h 30 · 15 min",
      ),
      "",
      "Constantes du 7 au 13 décembre 2026 uniquement",
      "Une valeur fictive par nuit renseignée, sans horaire de mesure ni méthode d’agrégation définis.",
      "",
      "Fréquence cardiaque · Battements par minute",
      "6 nuits sur 7 avec mesure",
      "2026-12-07   58 bpm",
      "2026-12-08   55 bpm",
      "2026-12-09   Non mesuré",
      "2026-12-10   61 bpm",
      "2026-12-11   63 bpm",
      "2026-12-12   56 bpm",
      "2026-12-13   59 bpm",
      "",
      "Données simulées. Ce relevé ne permet pas de poser un diagnostic.",
    ].join("\n"),
  );
  assert.equal(readingLabel("wristDeltaC", "Température"), "Température (écart)");
  assert.equal(readingLabel("heartBpm", "Fréquence"), "Fréquence");
});

test("incomplete or fully awake weekly rows have no onset to print", async () => {
  for (const kind of ["gap", "empty", "awake", "overlap", "mismatch"]) {
    const sources = week();
    const date = "2026-12-13";
    if (kind === "gap") sources.delete(date);
    if (kind === "empty") sources.get(date)!.read = async () => [];
    if (kind === "awake") sources.set(date, night(date, 0));
    if (kind === "overlap") sources.set(date, night(date, 1500 * minute));
    if (kind === "mismatch") sources.set(date, night("2026-12-14"));
    let reads = 0;
    for (const source of sources.values()) {
      const read = source.read.bind(source);
      source.read = () => {
        reads++;
        return read();
      };
    }
    await assert.rejects(
      readConsultationSleep(() => sources),
      {
        message:
          kind === "gap"
            ? "Missing consultation night"
            : kind === "overlap"
              ? "Invalid or overlapping observation window"
              : kind === "mismatch"
                ? "Observation key does not match the Paris date"
                : "Incomplete consultation night",
      },
    );
    if (kind !== "empty" && kind !== "awake") assert.equal(reads, 0);
  }
});

test("rounds raw elapsed means once, counting measured zero sleep and no unobserved days", async () => {
  const sources = new Map([
    ["2026-11-14", night("2026-11-14", 0, 15 * minute + 29_000)],
    ["2026-12-13", night("2026-12-13", 7 * minute + 1, 15 * minute + 31_000)],
    [
      "2026-12-02",
      {
        ...night("2026-12-02"),
        async read() {
          return [];
        },
      },
    ],
    [
      "2026-12-03",
      {
        ...night("2026-12-03"),
        async read() {
          return (await night("2026-12-03").read()).slice(0, 1);
        },
      },
    ],
    [
      "2026-12-04",
      {
        ...night("2026-12-04"),
        async read() {
          const [sample] = await night("2026-12-04").read();
          return [sample!, { ...sample!, stage: "awake" }];
        },
      },
    ],
  ]);
  for (const date of ["2026-11-13", "2026-12-14"])
    sources.set(date, {
      ...night(date),
      async read() {
        throw new Error("Outside selection");
      },
    });
  const data = await readConsultationSleep(() => sources, "30 jours");
  assert.ok(data);
  assert.deepEqual(data, {
    period: "30 jours",
    total: 30,
    complete: 2,
    sleep: "4 min",
    awake: "16 min",
    nights: [],
    months: [
      { label: "14–30 novembre", total: 17, complete: 1, sleep: "0 min", awake: "15 min" },
      { label: "1–13 décembre", total: 13, complete: 1, sleep: "7 min", awake: "16 min" },
    ],
  });
  const snapshot = makeConsultation(data, new Set());
  assert.deepEqual(snapshot, { ...data, series: [] });
  assert.throws(
    () =>
      makeConsultation(
        {
          ...data,
          nights: [{ date: "synthetic-marker", onset: "", wake: "", sleep: "", awake: "" }],
        },
        new Set(),
      ),
    { message: "Unexpected consultation dates" },
  );
  assert.equal(
    reportText(snapshot),
    [
      "SleepReport · Rapport médecin",
      "Données simulées. Réveils du 14 novembre au 13 décembre 2026, heure de Paris. 2 nuits complètes sur 30. 28 nuits exclues faute de données suffisantes. Par nuit complète, on compte en moyenne 4\u00a0min de sommeil et 16\u00a0min d’éveil cumulé pendant l’enregistrement. Ce relevé ne permet pas de poser un diagnostic.",
      "",
      "Du 14 novembre au 13 décembre 2026 · Réveils en heure de Paris",
      "Moyennes par nuit complète",
      "Réveils · Nuits complètes · Sommeil · Éveil cumulé",
      "14–30 novembre · 1/17 · 0 min · 15 min",
      "1–13 décembre · 1/13 · 7 min · 16 min",
      "",
      "Données simulées. Ce relevé ne permet pas de poser un diagnostic.",
    ].join("\n"),
  );
  assert.match(
    doctorSummary({ ...snapshot, complete: 29 }),
    /29 nuits complètes sur 30\. 1 nuit exclue /,
  );
});

test("an absent month never creates a zero duration and an absent year offers no export", async () => {
  assert.equal(await readConsultationSleep(() => new Map(), "12 mois"), null);
  const data = await readConsultationSleep(
    () => new Map([["2026-07-01", night("2026-07-01")]]),
    "6 mois",
  );
  assert.ok(data);
  assert.equal(data.total, 184);
  assert.equal(data.months.length, 6);
  assert.deepEqual(data.months.at(-1), {
    label: "1–31 décembre",
    total: 31,
    complete: 0,
    sleep: "Non disponible",
    awake: "Non disponible",
  });
  assert.match(
    doctorSummary(makeConsultation(data, new Set())),
    /1 nuit complète sur 184\. 183 nuits exclues /,
  );
});

test("each period exports only the chosen metrics and only on their seven wake dates", async () => {
  for (const { label } of periods) {
    const data = await readConsultationSleep(week, label);
    assert.ok(data);
    for (let mask = 0; mask < 2 ** choices.length; mask++) {
      const selected = choices.filter((_, index) => (mask & (1 << index)) !== 0);
      const report = makeConsultation(data, new Set(selected.map(({ id }) => id)));
      const text = reportText(report);
      const exported = text.split("\n").filter((line) => line.startsWith("2026-"));
      assert.equal(exported.length, selected.length * 7);
      assert.equal(exported.filter((line) => line.endsWith("Non mesuré")).length, selected.length);
      for (const choice of choices)
        assert.equal(text.includes(choice.title), selected.includes(choice));
      assert.equal(
        text.includes("Constantes du 7 au 13 décembre 2026 uniquement"),
        selected.length > 0,
      );
      assert.ok(exported.every((line) => /^2026-12-(07|08|09|10|11|12|13)   /.test(line)));
    }
  }
});
