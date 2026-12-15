import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test, type TestContext } from "node:test";

const verifier = readFileSync(
  new URL("../../scripts/verify-expo-skills.sh", import.meta.url),
  "utf8",
);
const ref = "6ec5639dbb9c75b2e5ee89ff7f0b2c1c0bae9f1f";
const grant =
  'allowed-tools: "Bash(node *expo-ui/scripts/list-components.js *), Bash(npx --yes @expo/agent-cli@latest *)"';
const skills = [
  "expo-overview",
  "expo-project-structure",
  "expo-router",
  "expo-native-ui",
  "expo-data-fetching",
  "expo-dev-client",
  "expo-module",
  "expo-upgrade",
  "expo-ui",
  "expo-animation",
  "expo-design-system",
];

function fixture(t: TestContext, upstreamGrant = grant) {
  const work = mkdtempSync(join(tmpdir(), "expo skills-"));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const upstream = join(work, `skills-${ref}`);
  const original = join(upstream, "plugins/expo/skills");
  const local = join(work, ".agents/skills");
  const archive = join(work, "fixture.tar.gz");
  for (const name of skills) {
    mkdirSync(join(original, name), { recursive: true });
    writeFileSync(join(original, name, "SKILL.md"), `---\nname: ${name}\n---\n`);
  }
  mkdirSync(join(original, "expo-ui/references"));
  writeFileSync(join(original, "expo-ui/references/ui.md"), "example\n");
  writeFileSync(join(upstream, "LICENSE"), "license\n");
  cpSync(original, local, { recursive: true });
  writeFileSync(join(local, "EXPO-LICENSE"), "license\n");
  mkdirSync(join(local, "sleepreport-design"));
  writeFileSync(join(local, "sleepreport-design/SKILL.md"), "project-owned\n");
  writeFileSync(join(original, "expo-ui/SKILL.md"), `---\nname: expo-ui\n${upstreamGrant}\n---\n`);
  execFileSync("tar", ["-czf", archive, `skills-${ref}`], { cwd: work });

  // Exercise the real checksum and extraction commands with only the archive pin changed.
  const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  writeFileSync(
    join(work, "verify.sh"),
    verifier.replace(/^checksum=[a-f0-9]{64}$/m, `checksum=${digest}`),
  );
  function stub(name: string, body: string) {
    writeFileSync(join(work, name), `#!/bin/sh\nset -eu\n${body}\n`, { mode: 0o755 });
  }
  stub(
    "curl",
    `while [ "$1" != --output ]; do shift; done
cp fixture.tar.gz "$2"`,
  );
  function verify(success = false) {
    const result = spawnSync("bash", ["verify.sh"], {
      cwd: work,
      encoding: "utf8",
      env: { ...process.env, PATH: [work, process.env.PATH].join(delimiter) },
      timeout: 10000,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    if (success) assert.equal(result.status, 0, result.stdout + result.stderr);
    else assert.notEqual(result.status, 0, result.stdout);
  }
  return { work, local, archive, stub, verify };
}

test("accepts only the sanitized Expo UI tree alongside project-owned skills", (t) => {
  fixture(t).verify(true);
});

test("rejects a bad digest before extraction", (t) => {
  const { work, archive, stub, verify } = fixture(t);
  writeFileSync(archive, "untrusted");
  stub("tar", "touch extracted");
  verify();
  assert.equal(existsSync(join(work, "extracted")), false);
});

test("fails closed when directory enumeration fails", (t) => {
  const { stub, verify } = fixture(t);
  stub("find", "exit 1");
  verify();
});

test("fails closed when directory enumeration fails during the recursive scan", (t) => {
  const { stub, verify } = fixture(t);
  stub("find", "if [ -e scanned ]; then exit 1; fi\ntouch scanned");
  verify();
});

for (const path of [
  "EXPO-LICENSE",
  "expo-ui/references/ui.md",
  "expo-animation/SKILL.md",
  "expo-design-system/SKILL.md",
]) {
  test(`rejects modified ${path}`, (t) => {
    const { local, verify } = fixture(t);
    writeFileSync(join(local, path), "changed\n");
    verify();
  });
}

test("rejects restoring the upstream shell grant", (t) => {
  const { local, verify } = fixture(t);
  writeFileSync(join(local, "expo-ui/SKILL.md"), `---\nname: expo-ui\n${grant}\n---\n`);
  verify();
});

test("rejects a change to the grant in the pinned source", (t) => {
  fixture(t, 'allowed-tools: "Bash(*)"').verify();
});

test("rejects a change to the grant in the pinned source even if the exact line is duplicated", (t) => {
  fixture(t, `${grant}\n${grant}`).verify();
});

test("rejects an extra reference file", (t) => {
  const { local, verify } = fixture(t);
  writeFileSync(join(local, "expo-ui/references/extra.md"), "extra");
  verify();
});

test("rejects a missing skill", (t) => {
  const { local, verify } = fixture(t);
  rmSync(join(local, "expo-animation"), { recursive: true });
  verify();
});

test("rejects a missing reference", (t) => {
  const { local, verify } = fixture(t);
  rmSync(join(local, "expo-ui/references/ui.md"));
  verify();
});

for (const path of ["expo-ui/.extra", "expo-unknown", "eas-unexpected", "EAS-workflows"]) {
  test(`rejects extra entry ${path}`, (t) => {
    const { local, verify } = fixture(t);
    mkdirSync(join(local, path));
    verify();
  });
}

for (const path of [
  ".agents",
  ".agents/skills",
  ".agents/skills/EXPO-LICENSE",
  ".agents/skills/expo-native-ui",
  ".agents/skills/expo-ui/references/ui.md",
]) {
  test(`rejects linked ${path} even with identical contents`, (t) => {
    const { work, verify } = fixture(t);
    const target = join(work, "target");
    renameSync(join(work, path), target);
    symlinkSync(target, join(work, path));
    verify();
  });
}

test("rejects a dangling EAS link", (t) => {
  const { local, verify } = fixture(t);
  symlinkSync("absent", join(local, "eas-workflows"));
  verify();
});

test("rejects a FIFO without attempting to read it", (t) => {
  const { local, verify } = fixture(t);
  const path = join(local, "expo-ui/references/ui.md");
  rmSync(path);
  execFileSync("mkfifo", [path]);
  verify();
});
