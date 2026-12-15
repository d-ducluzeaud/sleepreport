import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  chmodSync,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { parse } from "yaml";

const performance = "react-native-best-practices";
const quality = "sleepreport-code-quality";
const pins = {
  [performance]: {
    "SKILL.md": "01cb2850acb58902582c0ae395e8cd842e5590b3c06176c513cd0e52a4b30ca5",
    LICENSE: "6b4d67d192cedc90cabeac71e2fc1e24f158638192b8bf93d639b28bc42b62f1",
  },
  [quality]: {
    "SKILL.md": "680961ccfad53a37a77a126ac48bba03576ad01f26f1563d6761d2240c356a8b",
  },
};

function readSkillFile(path: string) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    assert.ok(stat.isFile() && !(stat.mode & 0o111), "Expected a regular non-executable file");
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

function verifySkill(dir: string, name: keyof typeof pins) {
  const files = pins[name];
  assert.ok(lstatSync(dir).isDirectory(), "Expected an ordinary skill directory");
  assert.deepEqual(readdirSync(dir).sort(), Object.keys(files).sort(), "Unexpected skill contents");
  for (const [file, digest] of Object.entries(files)) {
    const path = join(dir, file);
    const bytes = readSkillFile(path);
    if (file === "SKILL.md") {
      const header = /^---\n([\s\S]+?)\n---\n/.exec(bytes.toString("utf8"))?.[1];
      assert.ok(header, "Missing frontmatter");
      const metadata: unknown = parse(header);
      assert.ok(metadata && typeof metadata === "object" && "description" in metadata);
      assert.ok(typeof metadata.description === "string" && metadata.description.trim());
      assert.deepEqual(
        metadata,
        {
          name,
          description: metadata.description,
          ...(name === performance ? { license: "MIT" } : {}),
        },
        "Unexpected skill metadata",
      );
    }
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      digest,
      `Unexpected bytes in ${path}`,
    );
  }
}

for (const name of [performance, quality] as const) {
  test(`${name} contains only reviewed text with no tool grants`, () => {
    verifySkill(join(".agents/skills", name), name);
  });
}

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "sleepreport-skill-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "SKILL.md");
  writeFileSync(file, `---\nname: ${quality}\ndescription: Example\n---\nChanged instructions\n`);
  return { dir, file, verify: () => verifySkill(dir, quality) };
}

test("rejects a changed body under valid metadata", (t) => {
  assert.throws(fixture(t).verify, /Unexpected bytes/);
});

test("rejects tool grants before comparing digests", (t) => {
  const { file, verify } = fixture(t);
  writeFileSync(file, `---\nname: ${quality}\ndescription: Example\nallowed-tools: Bash\n---\n`);
  assert.throws(verify, /Unexpected skill metadata/);
});

test("rejects extra scripts and missing attribution", (t) => {
  const { dir, verify } = fixture(t);
  assert.throws(() => verifySkill(dir, performance), /Unexpected skill contents/);
  writeFileSync(join(dir, "helper.sh"), "");
  assert.throws(verify, /Unexpected skill contents/);
});

test("rejects executable files and directories in place of text files", (t) => {
  const { file, verify } = fixture(t);
  chmodSync(file, 0o755);
  assert.throws(verify, /regular non-executable/);
  rmSync(file);
  mkdirSync(file);
  assert.throws(verify, /regular non-executable/);
});

test("refuses to open a symbolic link even when it targets reviewed text", (t) => {
  const { file, verify } = fixture(t);
  rmSync(file);
  symlinkSync(join(process.cwd(), ".agents/skills", quality, "SKILL.md"), file);
  assert.throws(verify, { code: "ELOOP", syscall: "open" });
});
