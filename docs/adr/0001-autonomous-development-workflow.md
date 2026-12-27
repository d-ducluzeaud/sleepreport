# Separate agent execution from merge authority

Status: Accepted

SleepReport uses independent Codex Planner and Developer sessions, read-only CI, and a maintainer-started controller that runs a fresh Reviewer and Fixer for each eligible correction. The controller publishes evidence against the exact PR base and head and stops after three correction attempts. GitHub enforces the active branch rules at merge time. A trusted session checks evidence, conversations and human authorization on the exact revision.

OpenAI's GitHub integration supports automatic review and `@codex review`. Its GitHub review focuses on P0 and P1 issues. The documentation gives no contract for a mandatory, exact-head clean verdict or formal approval, so native feedback is advisory. Explicit evidence from a separately launched Codex session provides the wider review required by SleepReport. We chose a local trusted controller over running Codex with API keys in GitHub Actions for contributor-controlled PRs. [OpenAI GitHub review documentation](https://learn.chatgpt.com/docs/third-party/github) · [Codex GitHub Action security guidance](https://learn.chatgpt.com/docs/github-action#security-checklist)

The controller advances review and correction while maintainers retain merge authority. A maintainer configures the reporting identity, branch protection, and the human approval path. The controller needs supervised reconciliation if it loses the run ledger or PR head changes outside the loop. [GitHub required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)

The repository workflow checks evidence for visibility. During rollout a trusted session verifies the exact report through GitHub. The solo owner may delegate a single exact-revision merge or a finite sequence of low-risk merges under the [approval policy](../security/approval-policy.md). Each merge still requires a trusted session to verify the current revision and authority. Require an independently sourced workflow or App check before considering automatic merging.
