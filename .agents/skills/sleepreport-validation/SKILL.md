---
name: sleepreport-validation
description: Design or review SleepReport runtime guards, schemas and parsers for external app inputs, synthetic fixtures and Node review evidence.
---

# Validate a SleepReport input

## Find the owner

Trace the input from its source to the first calculation, write or publication. State which fields the consumer needs, their units, whether missing and null differ and what extra fields mean. Treat parsed JSON, route parameters, native results and command output as `unknown`. A type assertion cannot establish that contract.

Follow the [architecture](../../../docs/architecture.md). Keep route parameters in the route and SDK decoding in the platform adapter behind a typed port. Put feature rules in the owning `model/` and share pure rules through `src/domain/<context>/` only when multiple capabilities need them.

## Decode and check meaning

- Use a guard for a small contract. For a complex schema, infer its output type and follow the [proposed library comparison](../../../docs/adr/0005-runtime-validation.md) before adding a dependency. Keep Ajv in the Node harness.
- Check required own fields, types, finite values, ranges and allowed variants before normalizing once. Reject extra fields in closed contracts. Select only the fields needed from extensible responses. Avoid implicit coercion and silent defaults.
- Check cross-field rules separately. For a synthetic fixture, `[23:00, 00:00)` followed by `[00:00, 01:00)` across midnight UTC is contiguous. Reject impossible dates, zero duration, reversed or overlapping intervals. Keep unknown stages and gaps distinct from observed wakefulness.
- For controller evidence, test raw JSON before decoding can hide duplicates or rounding. Verify the exact head, base and requirements against trusted sources. Stop publication on missing, stale or contradictory evidence.

## Prove failure behavior

Return a controlled failure before downstream work. Give callers a stable error code or fixed message. Keep payloads, health data, credentials and raw exception text out of logs, reports and screenshots.

Use hand-generated synthetic data only. Start with a valid input, then vary one field at a time. Cover missing, null, wrong type, extra fields, limits and malformed input. Assert the normalized result or safe failure and verify that rejected input triggers no calculation, write or publication. Include a synthetic marker and assert it never appears in diagnostics.

Colocate behavioral tests, with route integration in `test/app/` and harness integration in `test/integration/`. Run [repository verification](../../../docs/development.md). Include new critical decisions in coverage and mutation checks, exercise them in the mutation runner and review survivors. Record evidence and unresolved assumptions for independent review. Follow [CODEOWNERS](../../../.github/CODEOWNERS) and the [approval policy](../../../docs/security/approval-policy.md) for sensitive boundaries and uncertain security or medical validation.
