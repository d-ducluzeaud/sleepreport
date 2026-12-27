import { expect, jest, test } from "@jest/globals";
import { minuitYear } from "@/composition/minuit-year";
import { readConsultationSleep } from "@/features/report";

test("the consultation reads only the seven displayed Paris nights and includes onset dates", async () => {
  const sources = new Map(minuitYear());
  const outside = jest.fn(async () => []);
  sources.set("2026-12-06", { ...sources.get("2026-12-06")!, read: outside });
  const rows = await readConsultationSleep(() => sources);
  expect(outside).not.toHaveBeenCalled();
  expect(rows.map(({ date, sleep, awake }) => [date, sleep, awake])).toEqual([
    ["2026-12-07", "7 h 12", "13 min"],
    ["2026-12-08", "7 h 38", "29 min"],
    ["2026-12-09", "7 h 08", "19 min"],
    ["2026-12-10", "7 h 32", "27 min"],
    ["2026-12-11", "8 h 00", "7 min"],
    ["2026-12-12", "7 h 23", "17 min"],
    ["2026-12-13", "7 h 28", "24 min"],
  ]);
  expect(rows.at(-1)).toMatchObject({ onset: "12 déc. 23:12", wake: "13 déc. 07:04" });
});
test("reject missing, mismatched and overlapping dates before reading a night", async () => {
  for (const kind of ["gap", "mismatch", "overlap"]) {
    const sources = new Map(minuitYear());
    const read = jest.fn(async () => []);
    const a = sources.get("2026-12-07")!;
    const b = sources.get("2026-12-08")!;
    sources.set("2026-12-07", { ...a, read });
    if (kind === "gap") sources.delete("2026-12-13");
    if (kind === "mismatch") sources.set("2026-12-13", a);
    if (kind === "overlap")
      sources.set("2026-12-08", { ...b, window: { ...b.window, startMs: a.window.endMs - 1 } });
    await expect(readConsultationSleep(() => sources)).rejects.toThrow();
    expect(read).not.toHaveBeenCalled();
  }
});
test("never print empty or partial sleep as zero hours", async () => {
  const sources = new Map(minuitYear());
  const source = sources.get("2026-12-07")!;
  sources.set("2026-12-07", {
    ...source,
    async read() {
      return [];
    },
  });
  await expect(readConsultationSleep(() => sources)).rejects.toThrow();
});
