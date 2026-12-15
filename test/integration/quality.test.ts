import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test, type TestContext } from "node:test";

function fixture(t: TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "sleepreport-quality-"));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));

  function write(name: string, source: string) {
    const file = join(cwd, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, source);
  }

  function run(tool: "oxlint" | "tsc", ...args: string[]) {
    const result = spawnSync(resolve("node_modules/.bin", tool), args, {
      cwd,
      encoding: "utf8",
      timeout: 60_000,
    });
    if (result.error) throw result.error;
    return result;
  }

  return { cwd, write, run };
}

test("Oxlint permits harness diagnostics and safe application code", (t) => {
  const { cwd, write, run } = fixture(t);
  copyFileSync(".oxlintrc.json", join(cwd, ".oxlintrc.json"));
  write("scripts/report.ts", 'console.log("Checks complete");');
  write("src/app/index.tsx", 'export const screen = <span>{"Sample"}</span>;');
  write("src/timer.ts", "export const delay = (run: () => void) => setTimeout(run, 10);");

  const result = run("oxlint", "--deny-warnings", ".");
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint rejects application logging, executable strings, raw HTML and type suppressions", (t) => {
  const { cwd, write, run } = fixture(t);
  copyFileSync(".oxlintrc.json", join(cwd, ".oxlintrc.json"));
  const cases = [
    ["src/log.ts", "eslint(no-console)", 'console.log("sample");'],
    ["src/features/home/index.tsx", "eslint(no-console)", 'console.error("sample");'],
    ["scripts/eval.ts", "eslint(no-eval)", 'eval("1 + 1");'],
    ["src/function.ts", "eslint(no-new-func)", 'new Function("return 1");'],
    ["src/interval.ts", "eslint(no-implied-eval)", 'setInterval("run()", 10);'],
    ["src/browser.ts", "eslint(no-implied-eval)", 'window.setTimeout("run()", 10);'],
    ["src/timer.ts", "eslint(no-implied-eval)", 'setTimeout("run()", 10);'],
    [
      "src/html.tsx",
      "react(no-danger)",
      'export const view = <div dangerouslySetInnerHTML={{__html: "sample"}} />;',
    ],
    ["src/url.ts", "eslint(no-script-url)", 'export const url = "javascript:run()";'],
    [
      "src/link.tsx",
      "react(jsx-no-script-url)",
      'export const link = <a href=" JavaScript:run()">Go</a>;',
    ],
    ["scripts/ignore.ts", "typescript(ban-ts-comment)", "// @ts-ignore\nexport const x = 1;"],
    ["src/unchecked.ts", "typescript(ban-ts-comment)", "// @ts-nocheck\nexport const x = 1;"],
    [
      "src/expect.ts",
      "typescript(ban-ts-comment)",
      "// @ts-expect-error: synthetic example\nexport const x: string = 1;",
    ],
  ] as const;
  for (const [file, , source] of cases) write(file, source);

  const result = run("oxlint", "--deny-warnings", "--format", "json", ".");
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const { diagnostics }: { diagnostics: { filename: string; code: string; severity: string }[] } =
    JSON.parse(result.stdout);
  for (const [file, code] of cases) {
    assert.ok(
      diagnostics.some((d) => d.filename === file && d.code === code && d.severity === "error"),
      `Expected ${code} in ${file}`,
    );
  }
});

for (const config of ["tsconfig.json", "tsconfig.harness.json"]) {
  test(`${config} checks types, control flow, overrides and unused code`, (t) => {
    const { write, run } = fixture(t);
    write("tsconfig.json", JSON.stringify({ extends: resolve(config), include: ["*.ts"] }));
    const check = () =>
      run("tsc", "--noEmit", "--pretty", "false", "--typeRoots", resolve("node_modules/@types"));
    write("safe.ts", "export function first(values: number[]) { return values[0] ?? 0; }");
    const safe = check();
    assert.equal(safe.status, 0, safe.stdout + safe.stderr);

    const cases = [
      ["implicit", 7006, "export function read(value) { return value; }"],
      ["index", 2322, "export const item: number = [1][0];"],
      ["optional", 2375, "export const item: { x?: number } = { x: undefined };"],
      ["returns", 7030, "export function read(ok: boolean) { if (ok) return 1; }"],
      [
        "fallthrough",
        7029,
        "export function read(n: number) { switch(n) { case 1: n++; case 2: return n; default: return 0; } }",
      ],
      ["override", 4114, "class Base { run() {} } export class Child extends Base { run() {} }"],
      ["local", 6133, "const unused = 1; export {};"],
      ["parameter", 6133, "export function run(unused: number) {}"],
      ["unreachable", 7027, "export function read() { return 1; return 2; }"],
      ["label", 7028, "unused: {}"],
    ] as const;
    for (const [name, , source] of cases) write(`${name}.ts`, source);

    const result = check();
    assert.equal(result.status, 2, result.stdout + result.stderr);
    for (const [name, code] of cases) {
      assert.match(
        result.stdout,
        new RegExp(`^${name}\\.ts\\(\\d+,\\d+\\): error TS${code}:`, "m"),
      );
    }
  });
}
