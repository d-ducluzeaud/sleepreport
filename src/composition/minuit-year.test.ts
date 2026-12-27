import { expect, test } from "@jest/globals";
import { minuit } from "./minuit";
import { minuitYear } from "./minuit-year";

test("the 365 sources are keyed by Paris morning in calendar order", async () => {
  const paris = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
  const year = minuitYear();
  expect(year.size).toBe(365);
  expect(year.get("2025-12-31")).toBeUndefined();
  expect(year.get("2027-01-01")).toBeUndefined();
  expect(year.get("2026-12-13")).toBe(minuit);
  let index = 0;
  for (const [date, source] of year) {
    expect(date).toBe(new Date(Date.UTC(2026, 0, ++index)).toISOString().slice(0, 10));
    expect(source.window.timeZone).toBe("Europe/Paris");
    expect(paris.format(source.window.endMs)).toBe(date);
    const samples = await source.read(source.window);
    expect(samples.length === 0).toBe(date.endsWith("-04"));
  }
});

test("repeated reads return the same observations independently", async () => {
  const source = minuitYear().get("2026-12-18")!;
  const samples = await source.read(source.window);
  const copy = await source.read(source.window);
  expect(samples).toStrictEqual(copy);
  expect(samples).not.toBe(copy);
  expect(samples[0]).not.toBe(copy[0]);
});

test.each([
  ["2026-03-29", "2026-03-28T23:41:00+01:00", "2026-03-29T09:32:00+02:00"],
  ["2026-10-25", "2026-10-24T23:53:00+02:00", "2026-10-25T07:47:00+01:00"],
])("the Paris clock change on %s keeps the original instants", (date, start, end) => {
  expect(minuitYear().get(date)?.window).toStrictEqual({
    startMs: Date.parse(start),
    endMs: Date.parse(end),
    timeZone: "Europe/Paris",
  });
});
