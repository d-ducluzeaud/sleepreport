# SleepReport mobile architecture

Use one Expo app and Expo Router's `src/app` convention. A route or layout handles navigation, parameters and linking, and renders a screen exported by its owning capability. Providers and bindings that span the whole app belong in `src/composition`. Keep config and app metadata assets at the repository root. Start the app from a currently supported stable Expo SDK, keep Expo's TypeScript base configuration for the app, and use `npx expo install` for compatible native versions. [Expo Router structure](https://docs.expo.dev/router/reference/src-directory/) · [Expo folder structure](https://expo.dev/blog/expo-app-folder-structure-best-practices)

| Directory                    | Owns                                                                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                   | Expo Router route modules and layouts.                                                                                                                                  |
| `src/composition/`           | App-wide providers and wiring between capabilities and adapters.                                                                                                        |
| `src/features/<capability>/` | Screens, data orchestration, state and private code that change together. Name modules for user capabilities, such as a future report flow.                             |
| `src/domain/<context>/`      | Shared, platform-independent rules and contracts when more than one capability genuinely needs them. Start with a feature-local `model/` for rules that have one owner. |
| `src/shared/`                | Reused UI and infrastructure. Keep shared native SDK wrappers under `src/shared/platform/`.                                                                             |

Code depends downward through the table. Consumers enter a capability or domain module through its `index.ts`. Modules at the same level stay independent. Compose a workflow involving several capabilities in a route or the composition layer. Keep a store, hook or component with the capability that owns it until a second consumer needs it. Introduce a separately versioned package only when there is a separate consumer or release boundary.

## Health data and native code

Use a typed port where a capability needs external health data. Keep SDK calls and permission prompts in a narrow platform adapter. Bind the adapter at the application or feature boundary and pass normalized values to calculation code. Pure domain rules have no UI, storage or platform imports, including indirect imports through a barrel. Exercise them with deterministic synthetic fixtures that cover date boundaries and units.

Use extensionless imports for platform modules with a portable default and `.ios`, `.android`, `.native` or `.web` variants as needed. Keep variant APIs consistent. Use Expo development builds when testing native modules and keep native configuration reproducible via Expo config and plugins where applicable. HealthKit, storage, export and transmission changes follow the [human approval policy](security/approval-policy.md). [Platform-specific modules](https://docs.expo.dev/router/advanced/platform-specific-modules/) · [Expo development builds](https://docs.expo.dev/develop/development-builds/introduction/) · [Continuous Native Generation](https://docs.expo.dev/workflow/continuous-native-generation/)

## Enforcement and next gates

`npm run typecheck` applies strict TypeScript, checked index access and exact optional properties to both the app and the harness. It checks for missing returns, switch fallthrough, missing `override` modifiers, unused locals and parameters, unreachable code and unused labels.

App modules must compile independently and use erasable TypeScript syntax. Prefer `as const` objects to enums. Access keys known only through an index signature with brackets, such as `items["key"]`. With `verbatimModuleSyntax`, use `import type` for type-only dependencies so the import disappears at runtime.

`npm run lint` rejects direct `console` calls under `src/`, including colocated tests. Harness scripts may print diagnostics. Never log health data. Oxlint also checks app and harness code for `eval`, the `Function` constructor, string timers, React raw HTML, `javascript:` URLs and TypeScript suppression directives. The timer and window globals in the lint configuration let Oxlint recognize string timers.

Both codebases require strict equality, `const` for bindings that never change and `let` for reassignment. Consolidate duplicate imports. Throw and reject with `Error` objects. Avoid `__proto__`, dynamic `delete`, the broad `Function` and `{}` types, redundant generic constraints and ambiguous non-null assertions. Oxlint also checks type-only imports and rejects unused disable directives.

These checks catch common patterns. Review aliases, computed URLs and data passed to other logging APIs separately. The integration suite runs the pinned tools on isolated synthetic files without executing the examples.

`npm run architecture:check` uses dependency-cruiser to check resolved and type-only imports. It blocks upward imports, cross-capability imports, private entry points, cycles, direct usage of known native health SDKs outside the platform boundary, Node built-ins in app code and impure model dependencies. Once `src/` exists, it checks iOS, Android and web with their respective extension variants. The graph checks approximate Metro resolution. Expo export checks bundling, and the [iOS simulator smoke test](development.md#ios-simulator-smoke-test) verifies that a native build renders the home screen.

Knip checks unused files, exports and dependencies. Use sibling `*.test.ts` or `*.test.tsx` files for unit and component tests. Keep Expo Router integration tests in `test/app/` because Expo reserves `src/app/` for routes and layouts. Keep tests that exercise the harness end to end in `test/integration/`. Knip includes the colocated tests as entries. During Expo bootstrap, run Expo Doctor and add app-level checks using Expo's Jest setup and React Native Testing Library. When the first native user journey exists, add a simulator or device test for that journey. Keep the existing Node suite for the harness and pure validation code. [Knip Expo support](https://knip.dev/reference/plugins/expo) · [Expo tools](https://docs.expo.dev/develop/tools/) · [Expo unit testing](https://docs.expo.dev/develop/unit-testing/)

Pure calculations may reuse platform-independent utilities from `src/shared/pure/`. The dependency graph also checks indirect imports from these utilities into UI, storage, other infrastructure and platform-suffixed modules.
