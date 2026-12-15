---
name: react-native-best-practices
description: Measure and investigate React Native performance regressions in cold startup, timeline interactions or memory use. Use only for performance work.
license: MIT
---

# Profile one interaction at a time

Adapted from Callstack's React Native Best Practices and _The Ultimate Guide to React Native Optimization_. See the [MIT license](LICENSE) and [source and scope](../../../docs/quality-skills.md).

Choose a reproducible scenario with synthetic data on an isolated test device or simulator. Record the revision, device, OS, build mode, fixture identifier, action sequence and number of trials. Use the same setup before and after each change. Keep raw traces, heap snapshots and payloads private. Use approved local tools only.

## Cold startup

Time a fresh process launch until a specific action works, such as opening details from a usable report summary. Identify the start and end markers. Count cold launches separately from prewarmed processes, resumes and reloads. Compare repeated release runs and report the median and range in milliseconds. If only first paint is observable, label it accordingly. A visible heading alone cannot establish interactivity.

## Timeline responsiveness

For example, open a synthetic night's details, advance through the same periods, then return to the summary. Capture frame times or dropped frames during that sequence, distinguishing JavaScript work from UI thread stalls. Record the display refresh rate.

- For JavaScript stalls, record that interaction in the React Native DevTools Profiler. Inspect the longest commit, which components rendered, how often and why. Check whether changing the selected period repeatedly rebuilds unrelated rows.
- If JavaScript is idle during a stall, inspect main-thread layout and drawing in Instruments or Android Studio. Compare the same gesture and time window.

Use development traces to locate the cost. Confirm user-visible gains with comparable release builds. Only recommend memoization or state changes when profiling links the cost to specific repeated work.

## Memory growth

Warm up the flow. Capture a baseline, repeat the same open, select and close sequence in equal batches, then measure at the same idle state after each batch. Compare retained JavaScript allocations after collection in the DevTools Memory panel. Trace retaining paths to listeners, timers or closures that outlive the screen. If the JavaScript heap settles while process memory keeps growing, inspect native allocations with Instruments or Android Studio. Distinguish a stable cache from objects retained on every cycle.

Report the before and after measurements with units and uncertainty. Recheck behavior with the same synthetic case. If the target flow or profiler is unavailable, state what remains unmeasured.
