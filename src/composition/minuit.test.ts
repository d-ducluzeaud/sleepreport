import { expect, test } from "@jest/globals";
import fixture from "../../fixtures/medical/synthetic-minuit.json";
import { minuit } from "./minuit";

test("the bundled synthetic source matches all of the validated Minuit fixture", async () => {
  expect(minuit.window).toStrictEqual({
    startMs: Date.parse("2026-12-12T22:12:00Z"),
    endMs: Date.parse("2026-12-13T06:04:00Z"),
    timeZone: "Europe/Paris",
  });
  const expected = fixture.samples.map(({ start, end, stage }) => ({
    startMs: Date.parse(start),
    endMs: Date.parse(end),
    stage,
  }));
  expect(await minuit.read(minuit.window)).toStrictEqual(expected);
  expect(await minuit.read(minuit.window)).toStrictEqual(expected);
});
