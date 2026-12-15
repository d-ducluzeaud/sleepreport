# Validate external values at their owning boundary

Status: Proposed

Treat external values as `unknown`. Parse once where they enter the [owning capability or adapter](../architecture.md). Pass normalized values to pure rules that enforce domain invariants. This proposal adds no dependency and changes no runtime behavior.

## Expo app

Use a small guard for a scalar or a short allowlist such as a route parameter. Handwritten checks become harder to audit when the same nested structures, variants or field errors recur. For the first such contract, evaluate one app schema library at a time. Infer the validated output type from the schema to prevent drift.

- Start with [Valibot](https://valibot.dev/guides/comparison/). Its independent functions let us compose reusable field checks and give the bundler an opportunity to omit unused code.
- Prefer [Zod 4](https://zod.dev/packages/zod) if its chainable methods or a required integration make the contract easier to maintain. Those methods can retain unused code.
- Consider [Zod Mini](https://zod.dev/packages/mini) for the Zod ecosystem with more granular imports. Its functional style gives up some method discovery.

Before adopting a library, run the same synthetic cases against a guard baseline and each candidate. Require equivalent accepted values, normalized output and safe failures. Use the same reachable contract, Expo settings and toolchain for clean production exports with `npm run expo:export`. Record revisions, versions and byte deltas against the baseline for iOS and Android Hermes bundles and web JavaScript separately. Verify behavior on Hermes. Upstream bundle examples cannot predict SleepReport size or runtime speed. Document the tradeoff in the adoption PR and keep at most one app schema library.

## Node review controller

Keep [Ajv](https://ajv.js.org/json-schema.html) for JSON Schema in the Node harness. A validator sees the decoded object after ordinary JSON parsing has discarded duplicate names and may have rounded numbers. Retain the approach proposed in [PR #23](https://github.com/d-ducluzeaud/sleepreport/pull/23). Check decoded keys per object and inspect original number tokens before Ajv validates the shape. Check revision identity and evidence independently afterward.

[lossless-json](https://github.com/josdejong/lossless-json) preserves numeric text, but cannot directly replace those checks. Its [duplicate handler](https://github.com/josdejong/lossless-json/blob/main/src/parse.ts#L69-L85) skips deeply equal values even with a custom callback. Its default `LosslessNumber` objects also need conversion for Ajv numeric schemas. Converting too early can admit a rounded fraction. The [jsonc-parser visitor](https://github.com/microsoft/node-jsonc-parser) exposes names and token offsets, but its error recovery requires strict JSON syntax checks, rejection of every parse error and tracking keys per object.

Consider a replacement only in a separate controller PR. Vet the exact version, provenance, license, dependencies and install scripts before pinning it in the lockfile. Compare both implementations on raw synthetic JSON and show that the replacement simplifies the code while preserving all of these behaviors.

- Reject duplicate decoded names even in nested metadata, including `{"id":1,"\u0069d":1}`.
- For safe integer fields, accept exact forms such as `1.00` and `100e-2` within bounds. Reject unsafe integers, rounded fractions such as `1.0000000000000001` and underflow such as `1e-999`.
- Preserve allowed unrelated GitHub metadata with ordinary JSON value types. Keep internal evidence schemas closed.
- Stop on invalid input. Never echo untrusted keys, values or parser diagnostics. Keep independent review and [human approvals](../security/approval-policy.md) in force.
