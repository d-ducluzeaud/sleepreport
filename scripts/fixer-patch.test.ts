import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { stageFixerPatch } from "./fixer-patch.ts";

function fixture(
  change: (dir: string) => void,
  verify: (
    git: (args: string[], input?: string, index?: string) => string,
    controller: string,
    patch: string,
  ) => void,
  reportMode = 0o644,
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
    chmodSync(join(controller, "report.ts"), reportMode);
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
    const gitDir = join(controller, ".git");
    const before = readdirSync(gitDir).sort();
    verify(git, controller, patch.stdout);
    assert.deepEqual(readdirSync(gitDir).sort(), before, "temporary index must be cleaned up");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("stages a correction from a metadata-free tree without changing the controller work tree", () => {
  fixture(
    (dir) => writeFileSync(join(dir, "report.ts"), "export const total = 2;\n"),
    (git, controller, patch) => {
      const entries = readdirSync(controller).sort();
      stageFixerPatch(patch, git(["rev-parse", "HEAD"]).trim(), (args, input, index) => {
        assert.deepEqual(
          readdirSync(controller).sort(),
          entries,
          "keep staging outside the work tree",
        );
        return git(args, input, index);
      });
      assert.equal(git(["show", ":report.ts"]), "export const total = 2;\n");
      assert.equal(
        readFileSync(join(controller, "report.ts"), "utf8"),
        "export const total = 1;\n",
      );
    },
  );
});

test("rejects executable additions, mode changes, symlinks and protected settings", () => {
  for (const [mode, change] of [
    [0o644, (dir: string) => writeFileSync(join(dir, "new.ts"), "new\n", { mode: 0o755 })],
    [0o644, (dir: string) => chmodSync(join(dir, "report.ts"), 0o755)],
    [0o755, (dir: string) => chmodSync(join(dir, "report.ts"), 0o644)],
    [0o644, (dir: string) => symlinkSync("report.ts", join(dir, "report-link.ts"))],
    [
      0o644,
      (dir: string) => {
        mkdirSync(join(dir, "docs"));
        writeFileSync(join(dir, "docs", "github-settings.md"), "Protected\n");
      },
    ],
  ] as const) {
    fixture(
      change,
      (git, _controller, patch) => {
        const head = git(["rev-parse", "HEAD"]).trim();
        const before = git(["write-tree"]);
        assert.throws(() => stageFixerPatch(patch, head, git), /protected paths or file modes/);
        assert.equal(git(["write-tree"]), before);
        assert.equal(git(["status", "--porcelain", "--untracked-files=all"]), "");
      },
      mode,
    );
  }
});

test("rejects empty or stale corrections before changing the index", () => {
  fixture(
    (dir) => writeFileSync(join(dir, "report.ts"), "export const total = 2;\n"),
    (git, _controller, patch) => {
      const head = git(["rev-parse", "HEAD"]).trim();
      const before = git(["write-tree"]);
      for (const empty of [null, "", " \n "]) {
        assert.throws(() => stageFixerPatch(empty, head, git), /did not return a Git patch/);
      }
      assert.throws(() => stageFixerPatch(patch, "stale-head", git), /not at the reviewed commit/);
      assert.equal(git(["write-tree"]), before);
    },
  );
});

test("does not overwrite existing staged work", () => {
  fixture(
    (dir) => writeFileSync(join(dir, "report.ts"), "export const total = 2;\n"),
    (git, controller, patch) => {
      const head = git(["rev-parse", "HEAD"]).trim();
      writeFileSync(join(controller, "report.ts"), "export const total = 7;\n");
      git(["add", "--", "report.ts"]);
      assert.throws(() => stageFixerPatch(patch, head, git));
      assert.equal(git(["show", ":report.ts"]), "export const total = 7;\n");
    },
  );
});

test("stages additions and deletions alongside edits", () => {
  for (const [change, status] of [
    [(dir: string) => writeFileSync(join(dir, "additional.ts"), "export const total = 2;\n"), "A"],
    [(dir: string) => rmSync(join(dir, "report.ts")), "D"],
  ] as const) {
    fixture(change, (git, _controller, patch) => {
      stageFixerPatch(patch, git(["rev-parse", "HEAD"]).trim(), git);
      assert.match(git(["diff", "--cached", "--name-status"]), new RegExp(`^${status}\\t`));
    });
  }
});

test("stages ordinary filenames that extend Git metadata names", () => {
  const paths = [
    ".gitattributes.example",
    ".gitignore.bak",
    ".gitmodules.txt",
    ".gitconfig.sample",
  ];
  fixture(
    (dir) => {
      for (const path of paths) writeFileSync(join(dir, path), "example\n");
    },
    (git, _controller, patch) => {
      stageFixerPatch(patch, git(["rev-parse", "HEAD"]).trim(), git);
      assert.deepEqual(
        git(["diff", "--cached", "--name-only"]).trim().split("\n").sort(),
        paths.sort(),
      );
    },
  );
});

test("keeps the original index when staged metadata is missing or malformed", () => {
  fixture(
    (dir) => writeFileSync(join(dir, "report.ts"), "export const total = 2;\n"),
    (git, _controller, patch) => {
      const head = git(["rev-parse", "HEAD"]).trim();
      const before = git(["write-tree"]);
      for (const metadata of ["", "unexpected\0", "metadata\0path\0unterminated"]) {
        const gitWithBadMetadata: typeof git = (args, input, index) =>
          args.includes("--raw") ? metadata : git(args, input, index);
        assert.throws(
          () => stageFixerPatch(patch, head, gitWithBadMetadata),
          /unexpected staged patch format/,
        );
        assert.equal(git(["write-tree"]), before);
      }
      assert.equal(git(["status", "--porcelain", "--untracked-files=all"]), "");
    },
  );
});

test("rejects malformed entries and Git metadata at any depth in the raw staged diff", () => {
  const entry = ":100644 100644 abcd123 123abcd M";
  const cases = [`prefix${entry}\0report.ts\0`, `${entry}suffix\0report.ts\0`, `${entry}\0\0`];
  for (const path of [
    ".git",
    ".git/config",
    ".gitignore",
    ".gitmodules",
    ".gitattributes",
    ".gitconfig",
  ]) {
    cases.push(`${entry}\0${path}\0`, `${entry}\0src/${path}\0`);
  }

  // Git itself prevents some of these paths from reaching the staged diff.
  const dir = mkdtempSync(join(tmpdir(), "sleepreport-raw-"));
  const original = join(dir, "index");
  try {
    writeFileSync(original, "original");
    for (const raw of cases) {
      const git = (args: string[], _input?: string, index?: string) => {
        if (args.includes("HEAD")) return "head";
        if (args.includes("--git-path")) return original;
        if (args.includes("--raw")) return raw;
        if (index) writeFileSync(index, "candidate");
        return "";
      };
      assert.throws(
        () => stageFixerPatch("patch", "head", git),
        /protected paths or file modes/,
        JSON.stringify(raw),
      );
      assert.equal(readFileSync(original, "utf8"), "original");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("preserves the staging error if the temporary index directory already disappeared", () => {
  fixture(
    (dir) => writeFileSync(join(dir, "report.ts"), "export const total = 2;\n"),
    (git, _controller, patch) => {
      const head = git(["rev-parse", "HEAD"]).trim();
      const interrupted: typeof git = (args, input, index) => {
        if (index) {
          rmdirSync(dirname(index));
          throw new Error("staging interrupted");
        }
        return git(args, input);
      };
      assert.throws(() => stageFixerPatch(patch, head, interrupted), /staging interrupted/);
      assert.equal(git(["status", "--porcelain", "--untracked-files=all"]), "");
    },
  );
});
