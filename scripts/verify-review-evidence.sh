#!/usr/bin/env bash
set -euo pipefail

pr=${1:-}
reporter=${2:-}
batch=false
if [[ $# -eq 5 && "$5" == --batch ]]; then
  batch=true
elif [[ $# -ne 4 ]]; then
  echo 'Expected four arguments and an optional trailing --batch.' >&2
  exit 2
fi
if [[ ! "$pr" =~ ^[1-9][0-9]*$ || ! "$reporter" =~ ^[1-9][0-9]*$ ]]; then
  echo 'Usage: bash verify-review-evidence.sh <pr-number> <reporter-id> <--issue number | --requirements-file file> [--batch]' >&2
  exit 2
fi
requirements_key() {
  local normalized source digest
  case "$3" in
    --issue)
      [[ "$4" =~ ^[1-9][0-9]*$ ]] || return 2
      source="issue:$4"
      normalized="$(gh api "repos/d-ducluzeaud/sleepreport/issues/$4" |
        jq -cer 'select(has("pull_request") | not) | [.title, .body]')"
      ;;
    --requirements-file)
      source=file
      normalized="$(jq -cn --rawfile body "$4" '["Maintainer-provided requirements", $body]')"
      ;;
    *) return 2 ;;
  esac
  digest="$(printf '%s' "$normalized" | shasum -a 256)"
  printf '%s:%s\n' "$source" "${digest%% *}"
}
endpoint="repos/d-ducluzeaud/sleepreport/pulls/$pr"
snapshot() {
  gh api "$endpoint" | jq -cer '
    select(.state == "open" and .base.ref == "main" and
      .base.repo.full_name == "d-ducluzeaud/sleepreport") |
    {head: .head.sha, base: .base.sha}'
}
before="$(snapshot)"
head="$(jq -er .head <<< "$before")"
base="$(jq -er .base <<< "$before")"
key="$(requirements_key "$@")"
prefix="<!-- sleepreport-review:v2 base=$base head=$head requirements=$key verdict="
latest_report() {
  gh api --paginate --slurp "$endpoint/reviews?per_page=100" |
  jq -er --arg head "$head" --arg prefix "$prefix" --argjson reporter "$reporter" --argjson batch "$batch" '
    [ .[][] | select(.user.id == $reporter and .commit_id == $head) ] |
    sort_by(.submitted_at, .id) | last |
    select(.state == "COMMENTED" and ((.body | split("\n")[0]) == ($prefix + "clean -->"))) |
    # Only the controller header is authoritative. Never infer low risk from a clean marker
    # or accept a declaration embedded in the free-form reviewer explanation.
    select(($batch | not) or (.body | split("\n") as $lines |
      $lines[1:12] == [
        "## Independent Codex review", "",
        ("Reviewed commit: `" + $head + "`"), "",
        "Outcome: **clean**", "",
        $lines[7], "",
        "Human approval required by policy: **no**", "",
        "```text"
      ] and
      ($lines[7] | test("^Automatic correction attempts used: [*][*][0-3]/3[*][*]$")) and
      $lines[-1] == "```" and
      ($lines[12:-1] | join("") | test("[^[:space:]]") and (contains("`") | not)) and
      ($lines | map(select(contains("Human approval required by policy:"))) | length) == 1
    )) |
    {url: .html_url, id, body}'
}
report="$(latest_report)"
test "$before" = "$(snapshot)"
test "$key" = "$(requirements_key "$@")"
test "$report" = "$(latest_report)"
printf 'Independent review verified for %s\n%s\n' "$head" "$(jq -er .url <<< "$report")"
