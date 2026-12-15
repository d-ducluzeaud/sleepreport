# SleepReport quality and performance guidance

Use [sleepreport-code-quality](../.agents/skills/sleepreport-code-quality/SKILL.md) for external input validation, asynchronous failures and the path from sleep samples to report UI. It is maintained locally. Use [react-native-best-practices](../.agents/skills/react-native-best-practices/SKILL.md) only to measure or diagnose React Native performance. Keep the existing [Expo workflow](expo-skills.md) for platform and UI work. Neither guide grants tools, installs dependencies or changes the [approval policy](security/approval-policy.md).

## Callstack source and adaptations

The performance guide adapts [Callstack Incubator's skill at 59e9d17446a248b21d86f078fcd0bd2d36db1ca4](https://github.com/callstackincubator/agent-skills/tree/59e9d17446a248b21d86f078fcd0bd2d36db1ca4/skills/react-native-best-practices). The [source archive](https://codeload.github.com/callstackincubator/agent-skills/tar.gz/59e9d17446a248b21d86f078fcd0bd2d36db1ca4) has SHA-256 `465eb5f821e0ce7e7bc59d6fe43be98782c3f52d95ba4345c71a4cf5553d6b4b`. The [MIT license](../.agents/skills/react-native-best-practices/LICENSE) is copied verbatim.

We condensed the measurement workflow and five upstream references under `references/` into one local guide.

- Cold starts draw on `native-measure-tti.md`.
- Timeline profiling draws on `js-measure-fps.md` and `js-profile-react.md`.
- Memory checks draw on `js-memory-leaks.md` and `native-memory-leaks.md`.

We added synthetic report scenarios and privacy constraints. We omitted commands, images, installation advice and unrelated optimizations. No upstream helper runs during discovery or verification.

## Review and verification

Run `node --test test/integration/quality-skills.test.ts` offline with the locked dependencies installed. The harness also runs this test during `npm run verify`. It checks the two directories, exact filenames, regular file modes, metadata and local SHA-256 digests, including the license. The archive digest identifies the upstream source. The offline checks only establish that local files match the recorded bytes.

For an update, review the full text and any proposed permission changes. For upstream changes, verify the pinned revision, archive digest and license again and record which material was adapted. After formatting, compare local digests with `shasum -a 256 .agents/skills/{react-native-best-practices/{SKILL.md,LICENSE},sleepreport-code-quality/SKILL.md}` and update the test pins for reviewed changes. Include both content and pin changes in independent review and obtain maintainer authorization for the protected paths.
