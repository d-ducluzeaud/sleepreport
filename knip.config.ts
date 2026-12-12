import { existsSync } from "node:fs";
import type { KnipConfig } from "knip";

const appExists = existsSync("src");

export default {
  entry: [
    "scripts/{check-architecture,review-pr,validate-fixtures}.ts",
    "scripts/**/*.test.ts",
    "test/**/*.test.ts",
    ...(appExists
      ? ["src/app/**/*.{ts,tsx}", "src/**/*.test.{ts,tsx}", "test/app/**/*.test.tsx"]
      : []),
  ],
  project: [
    "scripts/**/*.ts",
    "test/**/*.ts",
    ...(appExists ? ["src/**/*.{ts,tsx}", "test/app/**/*.tsx"] : []),
  ],
} satisfies KnipConfig;
