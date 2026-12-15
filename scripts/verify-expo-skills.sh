#!/usr/bin/env bash
set -euo pipefail
export LC_ALL=C

ref=6ec5639dbb9c75b2e5ee89ff7f0b2c1c0bae9f1f
checksum=17a44dde45d392ae013048377a70e3eb17ee5ebc7c41dbc85ca46bd3abf6cf14
vendor=(
  expo-overview expo-project-structure expo-router expo-native-ui
  expo-data-fetching expo-dev-client expo-module expo-upgrade
  expo-ui expo-animation expo-design-system
)
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

curl --proto '=https' --tlsv1.2 --fail --silent --show-error \
  "https://codeload.github.com/expo/skills/tar.gz/$ref" --output "$work/expo.tar.gz"
(cd "$work"; printf '%s  expo.tar.gz\n' "$checksum" | shasum -a 256 -c)
tar -xzf "$work/expo.tar.gz" -C "$work" "skills-$ref/LICENSE" "skills-$ref/plugins/expo/skills"

upstream="$work/skills-$ref"
original="$upstream/plugins/expo/skills"
skills=.agents/skills
for root in .agents "$skills" "$upstream" "$upstream/plugins" "$upstream/plugins/expo" "$original"; do
  [[ -d "$root" && ! -L "$root" ]] || { echo "Invalid skill root: $root" >&2; exit 1; }
done

# Run find directly so a failed scan cannot masquerade as an empty result.
exclude=(! -name EXPO-LICENSE)
trees=()
for skill in "${vendor[@]}"; do
  exclude+=(! -name "$skill")
  trees+=("$original/$skill" "$skills/$skill")
done
find "$skills" -mindepth 1 -maxdepth 1 \
  \( -iname 'expo-*' -o -iname 'eas-*' -o -iname expo -o -iname eas \) \
  "${exclude[@]}" -print > "$work/unexpected"
find "${trees[@]}" ! -type d ! -type f -print >> "$work/unexpected"
if [[ -s "$work/unexpected" ]]; then
  echo 'Unexpected Expo/EAS entries, links or special files:' >&2
  cat "$work/unexpected" >&2
  exit 1
fi

for license in "$upstream/LICENSE" "$skills/EXPO-LICENSE"; do
  [[ -f "$license" && ! -L "$license" ]] || { echo "Invalid license: $license" >&2; exit 1; }
done
cmp "$upstream/LICENSE" "$skills/EXPO-LICENSE"

# Remove only the pinned shell permission from the temporary upstream copy.
grant='allowed-tools: "Bash(node *expo-ui/scripts/list-components.js *), Bash(npx --yes @expo/agent-cli@latest *)"'
ui="$original/expo-ui/SKILL.md"
awk -v grant="$grant" '
  $0 == grant { removed++; next }
  { print }
  END { if (removed != 1) exit 1 }
' "$ui" > "$work/sanitized"
mv "$work/sanitized" "$ui"

for skill in "${vendor[@]}"; do
  diff -qr "$original/$skill" "$skills/$skill"
done
printf 'Expo skill provenance verified\n'
