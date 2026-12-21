import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function compilerVersion(manifest: unknown) {
  assert.ok(manifest && typeof manifest === "object" && "devDependencies" in manifest);
  const dependencies = manifest.devDependencies;
  assert.ok(dependencies && typeof dependencies === "object" && "typescript7" in dependencies);
  assert.ok(typeof dependencies.typescript7 === "string");
  assert.match(dependencies.typescript7, /^npm:typescript@7\.[1-9]\d*\.\d+$/u);
  return dependencies.typescript7.slice("npm:typescript@".length);
}

test("required checks use the pinned TypeScript 7 compiler for both projects", () => {
  const root: unknown = JSON.parse(readFileSync("package.json", "utf8"));
  const version = compilerVersion(root);
  assert.equal(
    execFileSync(process.execPath, ["node_modules/typescript7/bin/tsc", "--version"], {
      encoding: "utf8",
    }).trim(),
    `Version ${version}`,
  );
  assert.partialDeepStrictEqual(root, {
    scripts: {
      tsc7: "node node_modules/typescript7/bin/tsc",
      typecheck:
        "npm run tsc7 -- --noEmit -p tsconfig.harness.json && npm run tsc7 -- --noEmit -p tsconfig.json",
      "verify:code":
        "npm run format:check && npm run lint && npm run typecheck && npm run architecture:check && npm run dependencies:check && npm test && npm run fixtures:validate",
    },
  });
  const lock: unknown = JSON.parse(readFileSync("package-lock.json", "utf8"));
  for (const platform of ["linux-x64", "darwin-arm64"]) {
    const name = `typescript-${platform}`;
    assert.partialDeepStrictEqual(lock, {
      packages: {
        "": { devDependencies: { typescript7: `npm:typescript@${version}` } },
        "node_modules/typescript7": {
          name: "typescript",
          version,
          resolved: `https://registry.npmjs.org/typescript/-/typescript-${version}.tgz`,
          optionalDependencies: { [`@typescript/${name}`]: version },
        },
        [`node_modules/@typescript/${name}`]: {
          version,
          resolved: `https://registry.npmjs.org/@typescript/${name}/-/${name}-${version}.tgz`,
        },
      },
    });
  }
});

for (const platform of ["ios", "android", "web"]) {
  test(`dependency-cruiser discovers TS and TSX in ${platform} directory scans`, () => {
    const graph = execFileSync(
      "node_modules/.bin/depcruise",
      ["--config", ".dependency-cruiser.mjs", "--output-type", "json", "scripts", "src"],
      {
        encoding: "utf8",
        timeout: 60_000,
        env: { ...process.env, SLEEPREPORT_CRUISE_PLATFORM: platform },
      },
    );
    const report: unknown = JSON.parse(graph);
    assert.partialDeepStrictEqual(report, {
      modules: [{ source: "scripts/check-architecture.ts" }, { source: "src/app/index.tsx" }],
    });
  });
}
