import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

const config = resolve(".dependency-cruiser.mjs");
const cli = resolve("node_modules/dependency-cruiser/bin/dependency-cruiser.mjs");
const tsconfig = JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } });

function cruise(files: Record<string, string>, platform = "ios") {
  const cwd = mkdtempSync(join(tmpdir(), "sleepreport-architecture-"));
  try {
    for (const [name, content] of Object.entries({ "tsconfig.json": tsconfig, ...files })) {
      const file = join(cwd, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    }
    const result = spawnSync(
      process.execPath,
      [cli, "--config", config, "--output-type", "err", "src"],
      {
        cwd,
        env: { ...process.env, SLEEPREPORT_CRUISE_PLATFORM: platform },
        encoding: "utf8",
        timeout: 60_000,
      },
    );
    if (result.error) throw result.error;
    return { status: result.status, output: result.stdout + result.stderr };
  } finally {
    rmSync(cwd, { force: true, recursive: true });
  }
}

test("accepts aliases through public APIs and private imports within a capability", () => {
  const result = cruise({
    "src/app/index.ts": 'export { report } from "@/features/report";',
    "src/features/report/index.ts": 'export { report } from "./model/report";',
    "src/features/report/model/report.ts": 'export { duration as report } from "@/domain/sleep";',
    "src/domain/sleep/index.ts": 'export { duration } from "./duration";',
    "src/domain/sleep/duration.ts": "export const duration = 1;",
    "src/domain/sleep/duration.test.ts":
      'import { test } from "node:test"; test("duration", () => {});',
  });

  assert.equal(result.status, 0, result.output);
});

test("rejects upward, cross-capability, private API, cyclic and platform dependencies", () => {
  const result = cruise({
    "src/app/index.ts": 'export { report } from "@/features/report/model/report";',
    "src/features/report/model/report.ts": [
      'import { audit } from "../api/audit";',
      'import { history } from "@/features/history";',
      "export const report = [history, audit];",
    ].join("\n"),
    "src/features/report/api/audit.ts": 'export { readFile as audit } from "node:fs";',
    "src/features/history/index.ts": "export const history = 1;",
    "src/shared/clock.ts": 'export { report } from "@/app";',
    "src/shared/first.ts": 'export { second as first } from "./second";',
    "src/shared/second.ts": 'export { first as second } from "./first";',
  });

  assert.notEqual(result.status, 0, result.output);
  for (const rule of [
    "use-features-public-api",
    "no-cross-features-imports",
    "no-upward-imports-from-shared",
    "no-cycles",
    "application-has-no-node-builtins",
    "domain-models-are-platform-independent",
  ])
    assert.match(result.output, new RegExp(rule));
});

test("resolves the appropriate Expo platform source before the generic form", () => {
  const files = {
    "src/app/index.ts": 'export { report } from "@/features/report";',
    "src/features/report/index.ts": 'export { report } from "./implementation";',
    "src/features/report/implementation.ts": "export const report = 0;",
    "src/features/report/implementation.ios.ts": 'export { report } from "./detail";',
    "src/features/report/detail.ios.ts": "export const report = 1;",
  };
  const ios = cruise(files);
  assert.equal(ios.status, 0, ios.output);
  const web = cruise(files, "web");
  assert.equal(web.status, 0, web.output);
  const missingFallback = cruise(
    {
      ...files,
      "src/features/report/index.ts": 'export { report } from "./detail";',
    },
    "web",
  );
  assert.notEqual(missingFallback.status, 0, missingFallback.output);
  assert.match(missingFallback.output, /no-unresolved/);
});

test("only the platform boundary can import a native health SDK", () => {
  const files = {
    "node_modules/react-native-health/package.json":
      '{"name":"react-native-health","main":"index.js"}',
    "node_modules/react-native-health/index.js": "exports.read = () => [];",
    "src/shared/platform/healthkit.ts": 'export { read } from "react-native-health";',
  };
  const allowed = cruise(files);
  assert.equal(allowed.status, 0, allowed.output);
  const blocked = cruise({
    ...files,
    "src/features/report/api/healthkit.ts": 'export { read } from "react-native-health";',
  });
  assert.notEqual(blocked.status, 0, blocked.output);
  assert.match(blocked.output, /native-health-access-via-platform/);
});

test("pure models can share pure utilities but cannot reach UI or storage indirectly", () => {
  const files = {
    "src/domain/sleep/index.ts": 'export { date } from "@/shared/pure/date";',
    "src/shared/pure/date.ts": "export const date = '2025-01-01';",
  };
  const allowed = cruise(files);
  assert.equal(allowed.status, 0, allowed.output);
  const blocked = cruise({
    ...files,
    "src/shared/pure/date.ts": 'export { date } from "../storage/date";',
    "src/shared/storage/date.ts": 'export { date } from "../ui/date";',
    "src/shared/ui/date.ts": "export const date = '2025-01-01';",
  });
  assert.notEqual(blocked.status, 0, blocked.output);
  assert.match(
    blocked.output,
    /domain-models-are-platform-independent.*src\/shared\/storage\/date\.ts/,
  );
  assert.match(blocked.output, /domain-models-are-platform-independent.*src\/shared\/ui\/date\.ts/);
});

test("pure models reject transitive platform variants", () => {
  const files = {
    "src/domain/sleep/index.ts": 'export { date } from "@/shared/pure/date";',
    "src/shared/pure/date.ts": 'export { date } from "./clock";',
    "src/shared/pure/clock.ts": "export const date = '2025-01-01';",
    "src/shared/pure/clock.ios.ts": "export const date = '2025-01-02';",
  };
  const ios = cruise(files);
  assert.notEqual(ios.status, 0, ios.output);
  assert.match(
    ios.output,
    /pure-models-have-no-platform-variants.*src\/shared\/pure\/clock\.ios\.ts/,
  );
  const web = cruise(files, "web");
  assert.equal(web.status, 0, web.output);
});

test("pure models reject transitive platform-specific JSON", () => {
  const files = {
    "src/domain/sleep/index.ts": 'export { date } from "@/shared/pure/date";',
    "src/shared/pure/date.ts": 'export { default as date } from "./clock";',
    "src/shared/pure/clock.json": '{"date":"2025-01-01"}',
    "src/shared/pure/clock.ios.json": '{"date":"2025-01-02"}',
  };
  const ios = cruise(files);
  assert.notEqual(ios.status, 0, ios.output);
  assert.match(
    ios.output,
    /pure-models-have-no-platform-variants.*src\/shared\/pure\/clock\.ios\.json/,
  );
  const web = cruise(files, "web");
  assert.equal(web.status, 0, web.output);
});
