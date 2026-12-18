import assert from "node:assert/strict";
import { test } from "node:test";
import minuit from "../../fixtures/medical/synthetic-minuit.json" with { type: "json" };
import { validateFixture } from "../../scripts/validate-fixtures.ts";
import { summarizeNight } from "../../src/features/report/model/night.ts";
import { syntheticYear } from "../report/synthetic-year.ts";

const minute = 60_000;
const paris = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
const year = syntheticYear();

test("each call creates independent observations for all 365 Paris wake dates in 2026", () => {
  const copy = syntheticYear();
  assert.equal(year.length, 365);
  assert.notEqual(year, copy);
  let previousEnd = -Infinity;
  for (const [index, night] of year.entries()) {
    const other = copy[index];
    assert.ok(other);
    assert.deepEqual(night, other);
    assert.notEqual(night.window, other.window);
    assert.notEqual(night.samples, other.samples);
    const { startMs, endMs, timeZone } = night.window;
    assert.equal(timeZone, "Europe/Paris");
    assert.ok(previousEnd < startMs && startMs < endMs);
    assert.equal(
      paris.format(endMs),
      new Date(Date.UTC(2026, 0, index + 1)).toISOString().slice(0, 10),
    );
    previousEnd = endMs;
  }
});

test("each month has an empty fourth, a gap on the eighteenth and otherwise complete reports", () => {
  const totals = new Set<number>();
  for (const { window, samples } of year) {
    const date = paris.format(window.endMs);
    const summary = summarizeNight(window, samples);
    if (date.endsWith("-04")) {
      assert.equal(samples.length, 0);
      assert.equal(summary.status, "empty");
      continue;
    }
    const fixture = {
      kind: "synthetic",
      samples: samples.map(({ stage, startMs, endMs }) => ({
        stage,
        start: new Date(startMs).toISOString(),
        end: new Date(endMs).toISOString(),
      })),
    };
    validateFixture(fixture);
    assert.equal(samples.at(0)?.startMs, window.startMs);
    assert.equal(samples.at(-1)?.endMs, window.endMs);
    assert.ok(samples.filter((s) => s.stage === "awake").length >= 2);
    const elapsed = window.endMs - window.startMs;
    if (date.endsWith("-18")) {
      assert.equal(summary.status, "incomplete");
      assert.ok(summary.missingMs > 0);
      assert.equal(summary.unknownMs, 0);
      assert.equal(
        Object.values(summary.stageMs).reduce((a, b) => a + b) + summary.missingMs,
        elapsed,
      );
      continue;
    }
    assert.equal(summary.status, "complete");
    const { core, deep, rem, awake } = summary.stageMs;
    assert.ok(core > 0 && deep > 0 && rem > 0 && awake > 0);
    assert.equal(summary.observedMs, elapsed);
    assert.equal(summary.asleepMs, core + deep + rem);
    assert.equal(summary.asleepMs + awake, elapsed);
    totals.add(summary.asleepMs);
    if (date === "2026-12-13") {
      assert.deepEqual(fixture, minuit);
      assert.equal(summary.asleepMs, 448 * minute);
    }
  }
  assert.ok(totals.size > 60);
});

test("Paris clock changes affect local times while observations count elapsed minutes", () => {
  const clock = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  });
  function wallMinutes(ms: number) {
    const time = clock.format(ms);
    return Number(time.slice(0, 2)) * 60 + Number(time.slice(-2));
  }
  for (const [date, shift] of [
    ["2026-03-29", 60],
    ["2026-10-25", -60],
  ] as const) {
    const night = year.find(({ window }) => paris.format(window.endMs) === date);
    assert.ok(night);
    const summary = summarizeNight(night.window, night.samples);
    assert.equal(summary.status, "complete");
    const { startMs, endMs } = night.window;
    const wallSpan = (1440 + wallMinutes(endMs) - wallMinutes(startMs)) % 1440;
    assert.equal(summary.observedMs, (wallSpan - shift) * minute);
  }
});
