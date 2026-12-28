import common from "../stryker.config.json" with { type: "json" };

export default {
  ...common,
  commandRunner: { command: "node test/report/night.test.ts" },
  mutate: [
    "src/domain/consultation/index.ts",
    "src/features/report/consultation-sleep.ts",
    "src/features/vitals/report-text.ts",
    "src/features/vitals/report-csv.ts",
    "src/features/vitals/report-pdf.ts",
    "src/features/vitals/model/consultation.ts",
    "src/features/report/model/night.ts",
    "src/features/report/model/trends.ts",
    "src/features/report/model/history.ts",
    "src/features/report/ui/night.ts",
  ],
  ignorePatterns: [
    "**",
    "!src/domain/consultation/index.ts",
    "!src/features/report/consultation-sleep.ts",
    "!src/features/vitals/report-text.ts",
    "!src/features/vitals/report-csv.ts",
    "!src/features/vitals/report-pdf.ts",
    "!src/features/vitals/model/consultation.ts",
    "!src/features/report/model/night.ts",
    "!src/features/report/model/trends.ts",
    "!src/features/report/model/history.ts",
    "!src/features/report/ui/night.ts",
    "!test/report/*.ts",
    "!package.json",
  ],
  jsonReporter: { fileName: "coverage/mutation/report.json" },
};
