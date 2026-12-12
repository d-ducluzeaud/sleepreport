import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test(
  "rejects a different bundle identifier before invoking Xcode",
  { skip: process.platform !== "darwin" ? "Requires macOS PlistBuddy" : false },
  (t) => {
    const work = mkdtempSync(join(tmpdir(), "sleepreport-smoke-"));
    t.after(() => rmSync(work, { recursive: true, force: true }));

    const app = join(work, "Wrong App.app");
    mkdirSync(app);
    writeFileSync(
      join(app, "Info.plist"),
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>com.example.unrelated</string>
</dict>
</plist>
`,
    );

    const marker = join(work, "xcrun-invoked");
    writeFileSync(join(work, "xcrun"), '#!/bin/sh\n: > "$SLEEPREPORT_XCRUN_MARKER"\nexit 99\n', {
      mode: 0o755,
    });

    const script = fileURLToPath(new URL("./ios-simulator-smoke.sh", import.meta.url));
    const result = spawnSync("bash", [script, "00000000-0000-0000-0000-000000000000", app], {
      cwd: work,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: [work, dirname(process.execPath), process.env.PATH ?? ""].join(delimiter),
        SLEEPREPORT_XCRUN_MARKER: marker,
      },
    });

    assert.equal(result.error, undefined);
    assert.equal(existsSync(marker), false, "xcrun should not be called for a different bundle");
    assert.equal(result.status, 2);
    assert.match(result.stderr, /does not match the configured SleepReport identifier/);
  },
);
