import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizeNight } from "../../src/features/report/model/night.ts";
import { cases } from "./night-cases.ts";

for (const { name, window, samples, expected } of cases) {
  test(name, () => assert.deepEqual(summarizeNight(window, samples), expected));
}
