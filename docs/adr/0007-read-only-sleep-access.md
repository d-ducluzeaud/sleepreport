# Prototype read-only sleep access at the iOS boundary

Status: Proposed

For [issue #72](https://github.com/d-ducluzeaud/sleepreport/issues/72), keep [the Swift prototype](../../native/healthkit/) outside Expo autolinking. The demo remains synthetic. There is no native module, entitlement, usage description, storage, export, logging or network path.

## Access and observations

- On iOS 16 or later, `SleepAccess.device()` checks availability before creating a store. Only an explicit user action should call `requestReadAccess`. The [authorization request](<https://developer.apple.com/documentation/healthkit/hkhealthstore/requestauthorization(toshare:read:completion:)>) has an empty write set and reads only `sleepAnalysis`. Completion confirms that the request finished. Access may still be limited or absent.
- A separate `read` never requests permission. It returns visible samples, including a possible empty array. Never infer denial or absence of sleep from this result. Failures distinguish unavailability, invalid intervals, failed requests, failed queries and cancellation. Call the returned cancellation closure before replacing a read or leaving the screen. It stops a pending query and ignores late callbacks. Cancelling an authorization request discards its result but cannot dismiss the system sheet.
- Use explicit absolute dates. Round to the nearest Unix millisecond, reject invalid or collapsed intervals and clip observations to `[startMs, endMs)`. Convert local dates to instants upstream with the selected time zone. The query retrieves all overlaps in the requested window. Limit window size before activation to bound memory and main-thread work.
- Preserve the source bundle identifier in memory. It distinguishes sources, not individual devices or versions. Preserve [overlapping in-bed and sleep samples](https://developer.apple.com/documentation/healthkit/hkcategoryvaluesleepanalysis), unspecified sleep and unknown values. Leave gaps empty. Source selection, overlap resolution and handling of in-bed context need a separate decision before passing data to report calculations.

## Activation requires owner review

Follow the [approval policy](../security/approval-policy.md) for this draft and separately before enabling health access. A future local Expo module would wrap the Swift adapter behind a typed port under `src/shared/platform/`, validate native output there and bind it in composition. Review the purpose text (`NSHealthShareUsageDescription`), HealthKit capability and consent flow before adding them through Expo configuration. Keep a portable fallback and test the approved integration with a development build. Any storage, transmission or export needs separate approval.

## Offline verification

From the repository root on macOS with Xcode and Swift 6, run the synthetic executable and compile the adapter for iOS. The host test uses a fake store. Neither command executes the device adapter.

```sh
out=$(mktemp -d)
xcrun swiftc -swift-version 6 -warnings-as-errors native/healthkit/*.swift -o "$out/tests" && "$out/tests"
xcrun --sdk iphoneos swiftc -swift-version 6 -warnings-as-errors \
  -target arm64-apple-ios16.0 -parse-as-library -whole-module-optimization -emit-object \
  native/healthkit/SleepAccess.swift native/healthkit/HealthKitSleepStore.swift -o "$out/healthkit.o"
```

These checks are separate from the JavaScript coverage and mutation gates. They do not verify device authorization, actual HealthKit query behavior or Expo integration.
