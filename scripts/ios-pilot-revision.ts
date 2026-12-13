const commitSha = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const positiveDecimal = /^[1-9][0-9]*$/u;

interface PilotInputs {
  main: string;
  repositoryId: string;
  pullRequest: string;
  expectedHead: string;
}

interface PullRequestRef {
  ref?: string;
  sha?: unknown;
  repo?: { id?: number } | null;
}

interface GitHubPullRequest {
  number?: number;
  state?: string;
  head?: PullRequestRef | null;
  base?: PullRequestRef | null;
}

export function selectIosPilotRevision(
  { main, repositoryId, pullRequest, expectedHead }: PilotInputs,
  readPullRequest: (number: string) => unknown,
): { head: string; base: string; pullRequest: string } {
  if (!commitSha.test(main) || !positiveDecimal.test(repositoryId)) {
    throw new Error("Invalid dispatch revision or repository identifier.");
  }
  if (pullRequest === "" && expectedHead === "") {
    return { head: main, base: main, pullRequest };
  }
  if (!positiveDecimal.test(pullRequest) || !commitSha.test(expectedHead)) {
    throw new Error("Provide a PR number and its full commit SHA together.");
  }

  const pr = readPullRequest(pullRequest) as GitHubPullRequest | null;
  if (
    !pr ||
    String(pr.number) !== pullRequest ||
    pr.state !== "open" ||
    pr.head?.sha !== expectedHead ||
    String(pr.head.repo?.id) !== repositoryId ||
    pr.base?.ref !== "main" ||
    String(pr.base.repo?.id) !== repositoryId ||
    typeof pr.base.sha !== "string" ||
    !commitSha.test(pr.base.sha)
  ) {
    throw new Error("Expected an open same-repository PR targeting main at the requested head.");
  }

  return { head: expectedHead, base: pr.base.sha, pullRequest };
}
