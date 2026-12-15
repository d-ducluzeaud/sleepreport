---
name: sleepreport-code-quality
description: Implement or review SleepReport TypeScript changes involving external inputs, async failures, sleep stages, time zones or report presentation. Use for behavioral and negative tests of those boundaries.
---

# Protect the path from input to report

Follow the [capability boundaries](../../../docs/architecture.md) and [approval policy](../../../docs/security/approval-policy.md). Use hand-generated synthetic data only. Keep health data, credentials and raw payloads out of diagnostics.

## Check the boundary

- Treat parsed JSON, native responses and external command output as `unknown`. Validate structure with a guard or existing schema, then check invariants such as units, ordering and revision identity. A TypeScript assertion cannot establish validity. In review tooling, stop publication on absent, malformed or contradictory evidence.
- Await or return asynchronous work. Handle rejection explicitly at a callback boundary and test the failure state. For overlapping loads, check that a late response cannot overwrite a newer result.
- Keep SDK access in a platform adapter behind a typed port. Normalize once. Keep calculations pure and let the presentation adapter own labels and formatting.

## Test one synthetic night across boundaries

Exercise observable results through the owning module's public interface. Start with a failing example for changed behavior. Cover the relevant cases below alongside a valid baseline.

- Map model `core` to display `light` in presentation. Check the duration survives the conversion. Keep unknown stages, gaps and observed `awake` distinct. Test conflicting overlaps and a fully awake night separately from an empty window.
- Use explicit units and half-open intervals `[start, end)` on an absolute timeline. Check midnight, touching intervals, clipping, zero or reversed spans and both daylight-saving transitions. Compute elapsed time from instants and format with the intended time zone.
- During a repeated hour, two distinct instants may both display as 02:00. Check that selecting either updates the correct detail. Use stable interval identities for React keys. Local labels and array indices can collide or change.
- Keep render inputs immutable and pair subscriptions with cleanup. Check remounts and retries where relevant. Reuse the same synthetic scenario in model and UI tests without importing test fixtures into the app.

Run relevant tests and the [repository checks](../../../docs/development.md). Flag unvalidated medical assumptions and changes to permissions, storage, transmission or export for human review.
