#!/usr/bin/env bash
set -euo pipefail

ref=6ec5639dbb9c75b2e5ee89ff7f0b2c1c0bae9f1f
checksum=17a44dde45d392ae013048377a70e3eb17ee5ebc7c41dbc85ca46bd3abf6cf14
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

curl --proto '=https' --tlsv1.2 --fail --silent --show-error \
  "https://codeload.github.com/expo/skills/tar.gz/$ref" --output "$work/expo.tar.gz"
(cd "$work"; printf '%s  expo.tar.gz\n' "$checksum" | shasum -a 256 -c)
tar -xzf "$work/expo.tar.gz" -C "$work"

upstream="$work/skills-$ref"
skills=.agents/skills
cmp "$upstream/LICENSE" "$skills/EXPO-LICENSE"
for skill in expo-overview expo-project-structure expo-router expo-native-ui expo-data-fetching expo-dev-client expo-module expo-upgrade; do
  [[ -z "$(find "$upstream/plugins/expo/skills/$skill" "$skills/$skill" -type l -print)" ]]
  diff -r "$upstream/plugins/expo/skills/$skill" "$skills/$skill"
done
test ! -e "$skills/eas-workflows"
printf 'Expo skill provenance verified\n'
