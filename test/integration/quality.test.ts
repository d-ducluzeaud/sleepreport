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
    const command = tool === "tsc" ? process.execPath : resolve("node_modules/.bin/oxlint");
    const options = tool === "tsc" ? [resolve("node_modules/typescript7/bin/tsc"), ...args] : args;
    const result = spawnSync(command, options, {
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

  write("src/item.ts", "export type Item = { value: number };");
  write(
    "src/list.ts",
    `
    import type { Item } from "./item";
    export type List<T> = T[];
    export function first(items: List<Item>) {
      if (items.length === 0) throw new Error("Missing item");
      return items[0];
    }
  `,
  );
  write("scripts/reject.ts", 'export const fail = () => Promise.reject(new Error("failed"));');

  const result = run("oxlint", "--deny-warnings", ".");
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("Oxlint rejects unsafe patterns and inconsistent declarations in the app and harness", (t) => {
  const { cwd, write, run } = fixture(t);
  copyFileSync(".oxlintrc.json", join(cwd, ".oxlintrc.json"));
  const cases = [
    ["src/equality.ts", "eslint(eqeqeq)", "export const isZero = (n: number) => n == 0;"],
    [
      "scripts/imports.ts",
      "eslint(no-duplicate-imports)",
      'import { a } from "./pair";\nimport { b } from "./pair";\nexport const pair = [a, b];',
    ],
    ["src/variable.ts", "eslint(no-var)", "export var count = 0;"],
    ["src/constant.ts", "eslint(prefer-const)", "export let count = 0;"],
    ["src/prototype.ts", "eslint(no-proto)", "export const prototype = ({}).__proto__;"],
    ["src/throw.ts", "eslint(no-throw-literal)", 'throw "failed";'],
    [
      "scripts/reject.ts",
      "eslint(prefer-promise-reject-errors)",
      'export const fail = () => Promise.reject("failed");',
    ],
    [
      "src/function-type.ts",
      "typescript(no-unsafe-function-type)",
      "export type Callback = Function;",
    ],
    [
      "src/side-effects.ts",
      "typescript(no-import-type-side-effects)",
      'import { type Item } from "./item";\nexport type List = Item[];',
    ],
    ["src/empty.ts", "typescript(no-empty-object-type)", "export type Item = {};"],
    [
      "src/delete.ts",
      "typescript(no-dynamic-delete)",
      "export function remove(items: Record<string, number>, key: string) { delete items[key]; }",
    ],
    [
      "src/types.ts",
      "typescript(consistent-type-imports)",
      'import { Item } from "./item";\nexport type List = Item[];',
    ],
    [
      "src/constraint.ts",
      "typescript(no-unnecessary-type-constraint)",
      "export type List<T extends unknown> = T[];",
    ],
    [
      "src/assertion.ts",
      "typescript(no-confusing-non-null-assertion)",
      "export const isZero = (n?: number) => n! === 0;",
    ],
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
  const report: unknown = JSON.parse(result.stdout);
  for (const [filename, code] of cases) {
    assert.partialDeepStrictEqual(
      report,
      { diagnostics: [{ filename, code, severity: "error" }] },
      `Expected ${code} in ${filename}`,
    );
  }
});

test("Oxlint reports unused disable directives as errors", (t) => {
  const { cwd, write, run } = fixture(t);
  copyFileSync(".oxlintrc.json", join(cwd, ".oxlintrc.json"));
  write("src/disable.ts", "// oxlint-disable-next-line no-console\nexport const value = 1;");

  const result = run("oxlint", "--format", "json", ".");
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const report: unknown = JSON.parse(result.stdout);
  assert.ok(report && typeof report === "object" && "diagnostics" in report);
  assert.ok(Array.isArray(report.diagnostics));
  assert.equal(report.diagnostics.length, 1);
  const diagnostic: unknown = report.diagnostics[0];
  assert.ok(diagnostic && typeof diagnostic === "object");
  assert.ok("filename" in diagnostic && "severity" in diagnostic && "message" in diagnostic);
  assert.equal(diagnostic.filename, "src/disable.ts");
  assert.equal(diagnostic.severity, "error");
  assert.ok(typeof diagnostic.message === "string");
  assert.match(diagnostic.message, /^Unused oxlint-disable directive/);
});

const appCases = [
  ["signature", 4111, "export const read = (items: Record<string, number>) => items.value;"],
  ["imports", 1484, 'import { Item } from "./item";\nexport type List = Item[];'],
  ["ambient", 2748, "declare const enum Flags { A }\nexport const flag = Flags.A;"],
  ["enum", 1294, "export enum Flags { A }"],
] as const;

for (const config of ["tsconfig.json", "tsconfig.harness.json"]) {
  test(`${config} checks types, control flow, overrides and unused code`, (t) => {
    const { write, run } = fixture(t);
    write("tsconfig.json", JSON.stringify({ extends: resolve(config), include: ["*.ts"] }));
    const check = () =>
      run("tsc", "--noEmit", "--pretty", "false", "--typeRoots", resolve("node_modules/@types"));
    write("safe.ts", "export function first(values: number[]) { return values[0] ?? 0; }");
    if (config === "tsconfig.json") {
      write("item.ts", "export type Item = { value: number };");
      write(
        "lookup.ts",
        `
        import type { Item } from "./item";
        export const flags = { A: 0 } as const;
        export const read = (items: Record<string, Item>) => items["value"]?.value;
      `,
      );
    }
    const safe = check();
    assert.equal(safe.status, 0, safe.stdout + safe.stderr);

    const cases = [
      ...(config === "tsconfig.json" ? appCases : []),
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
    // Disable verbatimModuleSyntax for this probe because --showConfig includes implied options.
    if (config === "tsconfig.json") {
      const shown = run("tsc", "--showConfig", "--verbatimModuleSyntax", "false");
      assert.equal(shown.status, 0, shown.stdout + shown.stderr);
      const configReport: unknown = JSON.parse(shown.stdout);
      assert.partialDeepStrictEqual(configReport, { compilerOptions: { isolatedModules: true } });
    }
    for (const [name, code] of cases) {
      assert.match(
        result.stdout,
        new RegExp(`^${name}\\.ts\\(\\d+,\\d+\\): error TS${code}:`, "m"),
      );
    }
  });
}
