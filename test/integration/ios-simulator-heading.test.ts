import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// Coordinates are in a 2x iPhone image, measured from the bottom.
const fixtures = `
import AppKit

let size = NSSize(width: 780, height: 1688)
func draw(_ file: String, title: String = "SleepReport", sizePt: CGFloat = 39,
          x: CGFloat = 110, y: CGFloat = 1500, caption: String = "Sommeil enregistré",
          captionY: CGFloat = 1120, light: Bool = false) throws {
    let image = NSImage(size: size)
    image.lockFocus()
    (light ? NSColor.white : NSColor.black).setFill()
    NSRect(origin: .zero, size: size).fill()
    func label(_ text: String, _ points: CGFloat, _ origin: NSPoint) {
        NSAttributedString(string: text, attributes: [
            .font: NSFont.systemFont(ofSize: points, weight: .bold),
            .foregroundColor: light ? NSColor.black : NSColor.white,
        ]).draw(at: origin)
    }
    label(title, sizePt, NSPoint(x: x, y: y))
    label(caption, 32, NSPoint(x: 44, y: captionY))
    image.unlockFocus()
    let bitmap = NSBitmapImageRep(data: image.tiffRepresentation!)!
    try bitmap.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: file))
}

try draw("light.png", light: true)
try draw("dark.png")
try draw("wrong.png", title: "SleepReports")
try draw("lowercase.png", title: "sleepreport")
try draw("small.png", sizePt: 18)
try draw("outside.png", x: 420)
try draw("placeholder.png", sizePt: 64, x: 190, y: 800, caption: "")
try draw("loading.png", caption: "Chargement de la nuit")
try draw("misplaced.png", captionY: 210)
`;

test(
  "Vision requires the Minuit heading and recorded sleep caption in their launch regions",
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
    check("placeholder.png", 1);
    check("loading.png", 1);
    check("misplaced.png", 1);
  },
);
