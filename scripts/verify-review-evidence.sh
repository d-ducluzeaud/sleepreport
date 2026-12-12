#!/usr/bin/env bash
set -euo pipefail

pr=${1:-}
reporter=${2:-}
if [[ ! "$pr" =~ ^[1-9][0-9]*$ || ! "$reporter" =~ ^[1-9][0-9]*$ || $# -ne 2 ]]; then
  echo 'Usage: bash verify-review-evidence.sh <pr-number> <reporter-id>' >&2
  exit 2
fi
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
prefix="<!-- sleepreport-review:v1 base=$base head=$head verdict="
report="$(gh api --paginate --slurp "$endpoint/reviews?per_page=100" |
  jq -er --arg head "$head" --arg prefix "$prefix" --argjson reporter "$reporter" '
    [ .[][] | select(.user.id == $reporter and .commit_id == $head) ] |
    sort_by(.submitted_at, .id) | last |
    select(.state == "COMMENTED" and ((.body | split("\n")[0]) == ($prefix + "clean -->"))) |
    .html_url')"
test "$before" = "$(snapshot)"
printf 'Independent review verified for %s\n%s\n' "$head" "$report"
