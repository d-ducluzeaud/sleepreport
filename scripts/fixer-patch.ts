import { protectedPath } from "./review-policy.ts";

export function stageFixerPatch(
  patch: unknown,
  git: (args: string[], input?: string) => string,
): void {
  if (typeof patch !== "string" || !patch.trim()) {
    throw new Error("Escalation: fixer did not return a Git patch.");
  }

  git(["diff", "--cached", "--quiet"]);
  git(["apply", "--cached", "--whitespace=error-all", "-p2", "-"], patch);
  const staged = git(["diff", "--cached", "--raw", "--no-renames", "-z"]).split("\0");
  if (staged.pop() !== "" || staged.length === 0 || staged.length % 2 !== 0) {
    throw new Error("Escalation: unexpected staged patch format.");
  }
  for (let index = 0; index < staged.length; index += 2) {
    const metadata = staged[index] ?? "";
    const path = staged[index + 1] ?? "";
    const modes = /^:(000000|100644|100755) (000000|100644|100755) [0-9a-f]+ [0-9a-f]+ [ADM]$/.exec(
      metadata,
    );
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
  git(["diff", "--cached", "--check"]);
}
