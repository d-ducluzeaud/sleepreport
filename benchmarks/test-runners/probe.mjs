import { writeFileSync } from "node:fs";
import { memoryUsage } from "node:process";

export function observe(register, afterAll) {
  const results = [];
  let first, last;
  afterAll(() => {
    const rssBytes = memoryUsage().rss;
    writeFileSync(
      "probe.json",
      JSON.stringify({ results, first, last, rssBytes, coverage: globalThis.__coverage__ }),
      { flag: "wx" },
    );
  });
  return (name, body) =>
    register(name, () => {
      first ??= performance.timeOrigin + performance.now();
      let outcome = "passed";
      try {
        if (body() !== undefined) throw new Error("Expected synchronous report tests");
      } catch (error) {
        outcome = error.code === "ERR_ASSERTION" ? "assertion" : "error";
        throw error;
      } finally {
        last = performance.timeOrigin + performance.now();
        results.push({ name, outcome });
      }
    });
}
