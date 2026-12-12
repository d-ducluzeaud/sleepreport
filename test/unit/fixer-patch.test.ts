import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { stageFixerPatch } from "../../scripts/fixer-patch.ts";

function fixture(
  change: (dir: string) => void,
  verify: (
    git: (args: string[], input?: string, index?: string) => string,
    controller: string,
    patch: string,
  ) => void,
): void {
  const root = mkdtempSync(join(tmpdir(), "sleepreport-fixer-"));
  const controller = join(root, "controller");
  const exports = join(root, "exports");
  const original = join(exports, "original-files");
  const editable = join(exports, "fixer-files");
  try {
    mkdirSync(controller);
    mkdirSync(original, { recursive: true });
    mkdirSync(editable);
    const git = (args: string[], input?: string, index?: string) =>
      execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
        cwd: controller,
        encoding: "utf8",
        ...(input === undefined ? {} : { input }),
        ...(index === undefined ? {} : { env: { ...process.env, GIT_INDEX_FILE: index } }),
      });
    git(["init", "-q"]);
    writeFileSync(join(controller, "report.ts"), "export const total = 1;\n");
    git(["add", "--", "report.ts"]);
    git([
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.test",
      "commit",
      "-q",
      "--no-gpg-sign",
      "-m",
      "Base",
    ]);
    for (const dir of [original, editable]) git(["checkout-index", "--all", `--prefix=${dir}/`]);
    change(editable);
    const patch = spawnSync(
      "git",
      [
        "diff",
        "--no-index",
        "--binary",
        "--no-ext-diff",
        "--no-textconv",
        "--",
        "original-files",
        "fixer-files",
      ],
      {
        cwd: exports,
        encoding: "utf8",
      },
    );
    assert.equal(patch.status, 1, patch.stderr);
    verify(git, controller, patch.stdout);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("stages a correction from a metadata-free tree without changing the controller work tree", () => {
  fixture(
    (dir) => writeFileSync(join(dir, "report.ts"), "export const total = 2;\n"),
    (git, controller, patch) => {
      stageFixerPatch(patch, git(["rev-parse", "HEAD"]).trim(), git);
      assert.equal(git(["show", ":report.ts"]), "export const total = 2;\n");
      assert.equal(
        readFileSync(join(controller, "report.ts"), "utf8"),
        "export const total = 1;\n",
      );
    },
  );
});

test("rejects symlinks and protected settings in a Fixer patch", () => {
  for (const change of [
    (dir: string) => symlinkSync("report.ts", join(dir, "report-link.ts")),
    (dir: string) => {
      mkdirSync(join(dir, "docs"));
      writeFileSync(join(dir, "docs", "github-settings.md"), "Protected\n");
    },
  ]) {
    fixture(change, (git, _controller, patch) => {
      const head = git(["rev-parse", "HEAD"]).trim();
      const before = git(["write-tree"]);
      assert.throws(() => stageFixerPatch(patch, head, git), /protected paths or file modes/);
      assert.equal(git(["write-tree"]), before);
      git(["diff", "--cached", "--quiet"]);
    });
  }
});
