import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Render the home screen's bold 32 pt heading and colors at simulator scale.
const fixtures = `
import AppKit

let size = NSSize(width: 780, height: 1688)
func color(_ hex: Int) -> NSColor {
    func channel(_ shift: Int) -> CGFloat { CGFloat((hex >> shift) & 255) / 255 }
    return NSColor(srgbRed: channel(16), green: channel(8), blue: channel(0), alpha: 1)
}

func draw(_ file: String, text: String = "SleepReport", dark: Bool = false,
          fontSize: CGFloat = 64, y: CGFloat = 800) throws {
    let image = NSImage(size: size)
    image.lockFocus()
    color(dark ? 0x111827 : 0xf5f7fb).setFill()
    NSRect(origin: .zero, size: size).fill()
    let label = NSAttributedString(string: text, attributes: [
        .font: NSFont.systemFont(ofSize: fontSize, weight: .bold),
        .foregroundColor: color(dark ? 0xf3f6ff : 0x152239),
    ])
    label.draw(at: NSPoint(x: (size.width - label.size().width) / 2, y: y))
    image.unlockFocus()
    let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
    try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
}

try draw("light.png")
try draw("dark.png", dark: true)
// Fit the entire longer label in the search region while clearing the height threshold.
try draw("wrong.png", text: "SleepReports", fontSize: 56)
try draw("lowercase.png", text: "sleepreport")
try draw("small.png", fontSize: 24)
try draw("outside.png", y: 100)
`;

test(
  "Vision accepts only the centered, full-size SleepReport heading",
  { skip: process.platform !== "darwin" ? "Requires macOS Vision" : false },
  (t) => {
    const cwd = mkdtempSync(join(tmpdir(), "sleepreport-vision-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const source = fileURLToPath(
      new URL("../../scripts/ios-simulator-heading.swift", import.meta.url),
    );
    const cache = ["-module-cache-path", join(cwd, "modules")];
    const checker = join(cwd, "check-heading");
    const build = spawnSync("xcrun", ["swiftc", ...cache, source, "-o", checker], { cwd });
    assert.equal(build.status, 0, "Could not compile the Vision helper");

    function check(file: string, expected: number) {
      const result = spawnSync(checker, file ? [join(cwd, file)] : [], { cwd });
      assert.equal(result.status, expected, file || "missing argument");
      assert.equal(result.stdout.length, 0, "Unexpected output from Vision");
      assert.equal(result.stderr.length, 0, "Unexpected diagnostic from Vision");
    }

    writeFileSync(join(cwd, "broken.png"), "invalid image");
    check("broken.png", 2);
    check("missing.png", 2);
    check("", 2);

    const render = spawnSync("xcrun", ["swift", ...cache, "-"], { cwd, input: fixtures });
    assert.equal(render.status, 0, "Could not render synthetic screenshots");
    check("light.png", 0);
    check("dark.png", 0);
    check("wrong.png", 1);
    check("lowercase.png", 1);
    check("small.png", 1);
    check("outside.png", 1);
  },
);
