import { reportPdf } from "../../src/features/vitals/report-pdf.ts";
import { reportCsv } from "../../src/features/vitals/report-csv.ts";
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
    sleepMinutes: 450,
    awakeMinutes: 15,
    months: [],
    nights: Array.from({ length: 7 }, (_, i) => ({
      date: "2026-12-" + String(7 + i).padStart(2, "0"),
      onset: 6 + i + " déc. 23:00",
      wake: 7 + i + " déc. 06:30",
      sleep: "7 h 30",
      awake: "15 min",
      sleepMinutes: 450,
      awakeMinutes: 15,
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

test("weekly minutes preserve the preview precision, including a sub-minute duration and zero", async () => {
  const sources = week();
  sources.set("2026-12-07", night("2026-12-07", minute + 59_999, 30_000));
  sources.set("2026-12-08", night("2026-12-08", 1, 0));
  sources.set("2026-12-09", night("2026-12-09", minute, minute));
  const data = await readConsultationSleep(() => sources);
  assert.ok(data);
  const { nights } = makeConsultation(data, new Set());
  assert.deepEqual(
    nights
      .slice(0, 3)
      .map(({ sleep, sleepMinutes, awake, awakeMinutes }) => [
        sleep,
        sleepMinutes,
        awake,
        awakeMinutes,
      ]),
    [
      ["1 min", 1, "< 1 min", "<1"],
      ["< 1 min", "<1", "0 min", 0],
      ["1 min", 1, "1 min", 1],
    ],
  );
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
    sleepMinutes: 4,
    awakeMinutes: 16,
    nights: [],
    months: [
      {
        label: "14–30 novembre",
        start: "2026-11-14",
        end: "2026-11-30",
        sleepMinutes: 0,
        awakeMinutes: 15,
        total: 17,
        complete: 1,
        sleep: "0 min",
        awake: "15 min",
      },
      {
        label: "1–13 décembre",
        start: "2026-12-01",
        end: "2026-12-13",
        sleepMinutes: 7,
        awakeMinutes: 16,
        total: 13,
        complete: 1,
        sleep: "7 min",
        awake: "16 min",
      },
    ],
  });
  const input = {
    ...data,
    raw: "synthetic-marker",
    months: data.months.map((month) => ({ ...month, raw: "synthetic-marker", heartBpm: 99 })),
  };
  const snapshot = makeConsultation(input, new Set());
  assert.deepEqual(snapshot, { ...data, series: [] });
  for (const key of ["start", "end", "sleepMinutes", "awakeMinutes"]) {
    const month = Object.assign({ ...data.months[0]! }, { [key]: { raw: "synthetic-marker" } });
    assert.throws(
      () => makeConsultation({ ...data, months: [month, data.months[1]!] }, new Set()),
      {
        message: "Invalid consultation row",
      },
    );
  }
  assert.throws(
    () =>
      makeConsultation(
        {
          ...data,
          nights: [
            {
              date: "synthetic-marker",
              onset: "",
              wake: "",
              sleep: "",
              awake: "",
              sleepMinutes: 0,
              awakeMinutes: 0,
            },
          ],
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
    start: "2026-12-01",
    end: "2026-12-31",
    sleepMinutes: null,
    awakeMinutes: null,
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
      const csv = reportCsv(report);
      const lines = csv.split("\r\n");
      const width = 11 + selected.length;
      assert.equal(lines.pop(), "");
      assert.ok(lines.every((line) => line.split(";").length === width));
      const readings = lines.filter((line) => line.startsWith('"Constantes";'));
      assert.equal(readings.length, selected.length ? 7 : 0);
      assert.equal(lines.length, 2 + data.nights.length + data.months.length + readings.length);
      for (const choice of choices)
        assert.equal(csv.includes(choice.title), selected.includes(choice));
      const headings = [
        "Fréquence cardiaque (bpm)",
        "Fréquence respiratoire (resp./min)",
        "Saturation en oxygène (%)",
        "Température au poignet (écart en °C, référence simulée fixe)",
        "Variabilité de la fréquence cardiaque (SDNN en ms)",
      ];
      assert.deepEqual(
        lines[0]?.split(";").slice(9, -2),
        headings.filter((_, i) => mask & (1 << i)).map((title) => '"' + title + '"'),
      );
      for (const row of lines.slice(1, 2 + data.nights.length + data.months.length)) {
        assert.deepEqual(row.split(";").slice(9, -2), Array<string>(selected.length).fill('""'));
      }
      assert.equal(
        csv.includes("Constantes du 7 au 13 décembre 2026 uniquement."),
        selected.length > 0,
      );
      if (selected.length) {
        const coverage = selected.map(({ title }) => title + " (6/7)").join(", ");
        assert.ok(readings.every((row) => row.includes(coverage + ".")));
      }
      assert.ok(!csv.includes("journal"));
      for (const [index, line] of readings.entries()) {
        const date = "2026-12-" + String(7 + index).padStart(2, "0");
        const cells = line.split(";");
        assert.deepEqual(cells.slice(1, 9), [
          '"' + date + '"',
          '"' + date + '"',
          ...Array<string>(6).fill('""'),
        ]);
        assert.deepEqual(
          cells.slice(9, -2),
          report.series.map(({ values }) => {
            const value = values[index]!;
            return '"' + (value === "—" ? "" : value.replace("−", "-").replace("+", "")) + '"';
          }),
        );
      }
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

test("CSV keeps zero and sub-minute nights distinct and neutralizes spreadsheet text", async () => {
  const sources = week();
  sources.set("2026-12-07", night("2026-12-07", 30_000, 0));
  const data = await readConsultationSleep(() => sources);
  assert.ok(data);
  const report = makeConsultation(data, new Set(["wristDeltaC"]));
  const lines = reportCsv(report).split("\r\n");
  assert.equal(
    lines[0],
    '\uFEFF"Type";"Réveils du (inclus)";"Au (inclus)";"Nuits complètes";"Nuits prévues";"Sommeil (min)";"Éveil cumulé (min)";"Endormissement";"Réveil";"Température au poignet (écart en °C, référence simulée fixe)";"Fuseau";"Limites"',
  );
  assert.ok(lines[2]?.startsWith('"Nuit";"2026-12-07";"2026-12-07";"1";"1";"<1";"0";'));
  assert.ok(lines[2]?.includes("7 déc. 06:44"));
  assert.ok(lines[2]?.includes("7 déc. 06:45"));
  assert.ok(lines[9]?.includes(';"-0,2";'));
  assert.ok(lines[10]?.includes(';"0";'));
  assert.ok(
    lines[12]?.endsWith(
      ';"";"Europe/Paris";"Données simulées. Ce relevé ne permet pas de poser un diagnostic. Constantes du 7 au 13 décembre 2026 uniquement. Température au poignet (6/7). Une valeur fictive par nuit renseignée, sans horaire de mesure ni méthode d’agrégation définis."',
    ),
  );
  const row = report.nights[0]!;
  for (const sign of ["=", "+", "-", "@", "＝", "＋", "－", "＠"]) {
    const csv = reportCsv({
      ...report,
      nights: [{ ...row, onset: " \t\u0000\u200B" + sign + '1;"a"\r\nb', wake: "  heure  " }],
    });
    assert.ok(csv.includes(";\"'" + sign + '1;""a"" b";"heure";'));
  }
  const first = report.series[0]!;
  assert.throws(
    () => reportCsv({ ...report, series: [{ ...first, points: [] }] }),
    /Missing consultation reading/,
  );
  const invalid = reportCsv({
    ...report,
    series: [{ ...first, points: first.points.with(0, "invalid") }],
  });
  assert.ok(invalid.includes(';"N/D";'));
});

test("CSV clips partial months and preserves missing means", async () => {
  const data = await readConsultationSleep(week, "30 jours");
  assert.ok(data);
  const csv = reportCsv(makeConsultation(data, new Set()));
  const tail =
    ';"";"";"Europe/Paris";"Données simulées. Ce relevé ne permet pas de poser un diagnostic."';
  assert.deepEqual(csv.split("\r\n").slice(1), [
    '"Moyenne de la période";"2026-11-14";"2026-12-13";"7";"30";"450";"15"' + tail,
    '"Moyenne mensuelle";"2026-11-14";"2026-11-30";"0";"17";"";""' + tail,
    '"Moyenne mensuelle";"2026-12-01";"2026-12-13";"7";"13";"450";"15"' + tail,
    "",
  ]);
});

test("the CSV mean weights all complete nights equally across unequal months", async () => {
  const sources = new Map([
    ["2026-11-30", night("2026-11-30", 300 * minute, 40 * minute)],
    ...["2026-12-01", "2026-12-02", "2026-12-03"].map(
      (date) => [date, night(date, 500 * minute, 12 * minute)] as const,
    ),
  ]);
  const data = await readConsultationSleep(() => sources, "30 jours");
  assert.ok(data);
  const csv = reportCsv(makeConsultation(data, new Set()));
  assert.deepEqual(
    csv
      .trimEnd()
      .split("\r\n")
      .slice(1)
      .map((row) => row.split(";").slice(3, 7)),
    [
      ['"4"', '"30"', '"450"', '"19"'],
      ['"1"', '"17"', '"300"', '"40"'],
      ['"3"', '"13"', '"500"', '"12"'],
    ],
  );
});

test("the PDF handoff allowlists only preview fields for all 128 period and reading selections", async () => {
  const values = {
    heartBpm: ["58", "55", "—", "61", "63", "56", "59"],
    breathsPerMinute: ["16", "15", "14,5", "17", "—", "13", "15"],
    spo2Percent: ["98", "—", "97", "98", "96", "97", "98"],
    wristDeltaC: ["−0,2", "0", "+0,1", "—", "+0,3", "−0,1", "+0,2"],
    sdnnMs: ["48", "52", "46", "44", "51", "—", "49"],
  };
  for (const { label, dates } of periods) {
    const data = await readConsultationSleep(week, label);
    assert.ok(data);
    for (let mask = 0; mask < 2 ** choices.length; mask++) {
      const selected = choices.filter((_, index) => (mask & (1 << index)) !== 0);
      const report = makeConsultation(data, new Set(selected.map(({ id }) => id)));
      const snapshot = {
        ...report,
        journal: "synthetic-marker",
        nights: report.nights.map((row) => ({ ...row, journal: "synthetic-marker" })),
        months: report.months.map((row) => ({ ...row, journal: "synthetic-marker" })),
        series: report.series.map((row) => ({ ...row, journal: "synthetic-marker" })),
      };
      assert.deepEqual(reportPdf(snapshot), {
        dates,
        summary: doctorSummary(report),
        disclaimer: "Données simulées. Ce relevé ne permet pas de poser un diagnostic.",
        nights: data.nights.map(({ onset, wake, sleep, awake }) => ({ onset, wake, sleep, awake })),
        months: data.months.map((month) => ({
          label: month.label,
          coverage: month.complete + "/" + month.total,
          sleep: month.sleep,
          awake: month.awake,
        })),
        readings:
          selected.length === 0
            ? null
            : {
                period: "Constantes du 7 au 13 décembre 2026 uniquement",
                note: "Une valeur fictive par nuit renseignée, sans horaire de mesure ni méthode d’agrégation définis.",
                days: [7, 8, 9, 10, 11, 12, 13],
                series: selected.map(({ id, title, unit, short }) => ({
                  title: id === "wristDeltaC" ? "Température au poignet (écart)" : title,
                  unit,
                  short,
                  count: 6,
                  values: values[id],
                })),
              },
      });
    }
  }
});
