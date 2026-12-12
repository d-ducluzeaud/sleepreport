import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const hasApplication = existsSync("src");
const platforms = hasApplication ? ["ios", "android", "web"] : [""];
const targets = hasApplication ? ["src", "scripts", "test"] : ["scripts", "test"];

for (const platform of platforms) {
  if (platform) console.log(`Checking architecture for ${platform}`);
  const result = spawnSync(
    "depcruise",
    ["--config", ".dependency-cruiser.mjs", "--output-type", "err", ...targets],
    {
      env: { ...process.env, SLEEPREPORT_CRUISE_PLATFORM: platform },
      stdio: "inherit",
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
