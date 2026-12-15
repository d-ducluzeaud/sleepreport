import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

test("typed lint checks Expo and Node files in their own TypeScript projects", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "sleepreport-typed-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  symlinkSync(resolve("node_modules"), join(cwd, "node_modules"), "dir");
  for (const dir of ["src", "test/app", "scripts", "test/integration"]) {
    mkdirSync(join(cwd, dir), { recursive: true });
  }
  for (const file of [
    "package.json",
    "tsconfig.json",
    "tsconfig.harness.json",
    "scripts/tsconfig.json",
    "test/integration/tsconfig.json",
    "scripts/oxlint.typed.json",
  ]) {
    copyFileSync(file, join(cwd, file));
  }

  function lint() {
    const result = spawnSync("npm", ["run", "--silent", "lint:typed", "--", "--format", "json"], {
      cwd,
      encoding: "utf8",
      timeout: 60_000,
    });
    if (result.error) throw result.error;
    return result;
  }

  // Each promise type comes only from the declarations included by its project.
  writeFileSync(join(cwd, "src/app.d.ts"), "declare function appTask(): Promise<void>;");
  writeFileSync(join(cwd, "scripts/harness.d.ts"), "declare function nodeTask(): Promise<void>;");
  const files = [
    ["src/screen.tsx", "appTask"],
    ["test/app/route.test.tsx", "appTask"],
    ["scripts/check.ts", "nodeTask"],
    ["test/integration/check.test.ts", "nodeTask"],
  ] as const;
  const state = 'type State = { kind: "ok" } | { kind: "failed" };';
  for (const [file, task] of files) {
    writeFileSync(
      join(cwd, file),
      `
      ${state}
      export async function handle(input: State) {
        const value: unknown = JSON.parse("null");
        if (typeof value === "string") await ${task}();
        switch (input.kind) {
          case "ok": return 1;
          case "failed": return 0;
        }
      }
    `,
    );
  }
  writeFileSync(
    join(cwd, "scripts/register.test.ts"),
    'import { test } from "node:test"; test("ok", () => {});',
  );
  const safe = lint();
  assert.equal(safe.status, 0, safe.stdout + safe.stderr);

  for (const [file, task] of files) {
    writeFileSync(
      join(cwd, file),
      `
      ${state}
      ${task}();
      [1].forEach(${task});
      export const reject = () => Promise.reject("oops");
      export const value = JSON.parse("null");
      export const read = () => JSON.parse("null").get();
      declare function accept(text: string): void;
      accept(JSON.parse("null"));
      export function handle(input: State) {
        switch (input.kind) {
          case "ok": return 1;
        }
        return 0;
      }
    `,
    );
  }
  writeFileSync(
    join(cwd, "scripts/local.test.ts"),
    "function test() { return Promise.reject(new Error()); } void test();",
  );
  const unsafe = lint();
  assert.equal(unsafe.status, 1, unsafe.stdout + unsafe.stderr);
  const report: unknown = JSON.parse(unsafe.stdout);
  function expectError(filename: string, rule: string) {
    const code = `typescript(${rule})`;
    assert.partialDeepStrictEqual(
      report,
      { diagnostics: [{ filename, code, severity: "error" }] },
      `Expected ${code} in ${filename}`,
    );
  }
  for (const [file] of files) {
    for (const rule of [
      "no-floating-promises",
      "no-misused-promises",
      "no-unsafe-argument",
      "no-unsafe-assignment",
      "no-unsafe-call",
      "no-unsafe-member-access",
      "no-unsafe-return",
      "prefer-promise-reject-errors",
      "switch-exhaustiveness-check",
    ]) {
      expectError(file, rule);
    }
  }
  expectError("scripts/local.test.ts", "no-floating-promises");
});
