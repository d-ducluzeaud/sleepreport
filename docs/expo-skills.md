# Expo agent skills

SleepReport vendors eleven skills from the [official Expo Skills catalog](https://docs.expo.dev/skills/) under `.agents/skills/`. The source is [expo/skills at 6ec5639](https://github.com/expo/skills/tree/6ec5639dbb9c75b2e5ee89ff7f0b2c1c0bae9f1f/plugins/expo/skills), with the [MIT license](../.agents/skills/EXPO-LICENSE). The project maintains [sleepreport-design](../.agents/skills/sleepreport-design/SKILL.md) separately for Minuit V2, French copy, iPhone accessibility and visual review.

| Skill                                   | Use                                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `expo-overview`                         | Select the appropriate Expo workflow and tools.                                                                                     |
| `expo-project-structure`, `expo-router` | Scaffold an Expo project and work on navigation. Follow SleepReport's [module boundaries](architecture.md) for directory decisions. |
| `expo-native-ui`, `expo-ui`             | Lay out screens and check native controls against the project's pinned dependencies.                                                |
| `expo-design-system`                    | Define shared tokens and reusable component conventions or review visual consistency.                                               |
| `expo-animation`                        | Evaluate motion, gestures, transitions, haptics and reduced motion.                                                                 |
| `expo-data-fetching`                    | Build and test asynchronous data access.                                                                                            |
| `expo-dev-client`, `expo-module`        | Use development builds and plan or write native modules.                                                                            |
| `expo-upgrade`                          | Upgrade the Expo SDK.                                                                                                               |

## Provenance and execution

CI runs `bash scripts/verify-expo-skills.sh`. It checks the archive's pinned SHA-256 before extraction, verifies the license and compares every file recursively against the allowlist. It rejects unexpected Expo or EAS entries, symbolic links, special files and failed scans. Local project skills are outside the upstream comparison.

The only change to the pinned source removes the `allowed-tools` line from `expo-ui/SKILL.md`. This line grants shell access to a component helper and a floating `@latest` command. The verifier applies the same exact removal to its temporary upstream copy before comparing bytes. The EAS workflow skill and its remote-fetch helper remain excluded.

Treat the examples and bundled helper as references. Vendoring grants no permission to run helpers, install packages or use floating commands. Use versioned documentation and reviewed, lockfile-pinned tools. Keep external feedback, builds, deployments, permissions and secrets subject to the [approval policy](security/approval-policy.md).
