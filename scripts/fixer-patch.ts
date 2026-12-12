import { mkdtempSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { protectedPath } from "./review-policy.ts";

export function stageFixerPatch(
  patch: unknown,
  expectedHead: string,
  git: (args: string[], input?: string, index?: string) => string,
): void {
  if (typeof patch !== "string" || !patch.trim()) {
    throw new Error("Escalation: fixer did not return a Git patch.");
  }

  if (git(["rev-parse", "HEAD"]).trim() !== expectedHead) {
    throw new Error("Escalation: the controller checkout is not at the reviewed commit.");
  }
  git(["diff", "--cached", "--quiet"]);
  const index = git(["rev-parse", "--path-format=absolute", "--git-path", "index"]).trim();
  const directory = mkdtempSync(join(dirname(index), "fixer-index-"));
  const candidate = join(directory, "index");
  try {
    git(["read-tree", expectedHead], undefined, candidate);
    git(["apply", "--cached", "--whitespace=error-all", "-p2", "-"], patch, candidate);
    const staged = git(
      ["diff", "--cached", "--raw", "--no-renames", "-z"],
      undefined,
      candidate,
    ).split("\0");
    if (staged.pop() !== "" || staged.length === 0 || staged.length % 2 !== 0) {
      throw new Error("Escalation: unexpected staged patch format.");
    }
    for (let index = 0; index < staged.length; index += 2) {
      const metadata = staged[index] ?? "";
      const path = staged[index + 1] ?? "";
      const modes =
        /^:(000000|100644|100755) (000000|100644|100755) [0-9a-f]+ [0-9a-f]+ [ADM]$/.exec(metadata);
      const modeChange =
        modes &&
        modes[1] !== modes[2] &&
        modes[2] !== "000000" &&
        !(modes[1] === "000000" && modes[2] === "100644");
      if (
        !modes ||
        modeChange ||
        !path ||
        /(^|\/)\.git(?:\/|attributes$|ignore$|modules$|config$|$)/i.test(path) ||
        protectedPath(path.toLowerCase())
      ) {
        throw new Error("Escalation: fixer patch touches protected paths or file modes.");
      }
    }
    git(["diff", "--cached", "--check"], undefined, candidate);
    renameSync(candidate, index);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
