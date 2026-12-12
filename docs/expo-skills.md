# Expo agent skills

The repository includes eight skills from the Expo team's [official Expo Skills catalog](https://docs.expo.dev/skills/). They are vendored unmodified under `.agents/skills/` from [expo/skills at 6ec5639](https://github.com/expo/skills/tree/6ec5639dbb9c75b2e5ee89ff7f0b2c1c0bae9f1f/plugins/expo/skills) with the [MIT license](../.agents/skills/EXPO-LICENSE). They are discoverable by Codex from the repository on the next turn.

| Skill                                   | Use                                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `expo-overview`                         | Select the appropriate Expo workflow and tools.                                                                                     |
| `expo-project-structure`, `expo-router` | Scaffold an Expo project and work on navigation. Follow SleepReport's [module boundaries](architecture.md) for directory decisions. |
| `expo-native-ui`, `expo-data-fetching`  | Build and test mobile UI and asynchronous data access.                                                                              |
| `expo-dev-client`, `expo-module`        | Use development builds and plan or write native modules.                                                                            |
| `expo-upgrade`                          | Upgrade the Expo SDK.                                                                                                               |

Use the appropriate skill when a task reaches that area. Keep external feedback, builds, deployments, permissions and secrets subject to the repository approval policy.

CI runs `bash scripts/verify-expo-skills.sh` to compare byte-for-byte against the checksummed, pinned Expo archive. The EAS workflow skill and its remote-fetch helper are excluded. Use versioned Expo documentation and approved, lockfile-pinned tools for EAS work.
