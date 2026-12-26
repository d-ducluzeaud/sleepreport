import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");

// The checked-in fixture puts each bare script tag on its own line.
function fixtureScripts(source) {
  const message = "Expected two inline scripts with nonempty bodies in the export fixture";
  const lines = source.split("\n");
  const markers = [];
  const expected = ["<script>", "</script>", "<script>", "</script>"];
  for (const [index, line] of lines.entries()) {
    const tag = line.trim().toLowerCase();
    if (!tag.includes("<script") && !tag.includes("</script")) continue;
    assert.ok(tag === expected[markers.length], message);
    markers.push(index);
  }
  assert.equal(markers.length, expected.length, message);
  return [0, 2].map((start) => {
    const script = lines.slice(markers[start] + 1, markers[start + 1]).join("\n");
    assert.ok(script.trim(), message);
    return script;
  });
}

const scripts = fixtureScripts(html);
const model = {};
runInNewContext(scripts[0], model);

test("fixture scripts preserve source and order regardless of tag case", () => {
  const fixture = "<SCRIPT>\nmodelName()\n</SCRIPT>\n<ScRiPt>\nopenPage()\n</sCrIpT>";
  assert.deepEqual(fixtureScripts(fixture), ["modelName()", "openPage()"]);
});

test("fixture requires exactly two nonempty inline scripts", () => {
  const block = "<script>\nmodelName()\n</script>";
  for (const fixture of [
    block,
    block + "\n<script>\n  \n</script>",
    block + "\n" + block + "\n<SCRIPT>\nextra()\n</SCRIPT>",
    block + "\n<script>\nopenPage()",
    block + '\n<script src="external.js"></script>\n' + block,
  ]) {
    assert.throws(() => fixtureScripts(fixture), /Expected two inline scripts/);
  }
});

test("default review keeps missing mornings and omits times and journal entries", () => {
  const [headers, ...rows] = model.consultation({});
  assert.equal(rows.length, 14);
  assert.match(headers[0], /Données simulées/);
  assert.match(headers[0], /Europe\/Paris/);
  assert.equal(headers.slice(1).join("|"), "Sommeil (min)|Éveil (min)");
  assert.equal(rows[0].join("|"), "01/06/2026|420|22");
  assert.equal(rows[3].join("|"), "04/06/2026|Non mesuré|Non mesuré");
  assert.equal(rows[10].join("|"), "11/06/2026|Non mesuré|Non mesuré");
  assert.equal(rows[13].join("|"), "14/06/2026|425|31");
  assert.ok(rows.every((row) => row.length === 3));
});

test("time and journal opt-ins are independent, with Paris dates on both sides of midnight", () => {
  const times = model.consultation({ times: true });
  assert.equal(times[0].length, 4);
  assert.equal(times[0][3], "Endormissement");
  assert.equal(times[1][3], "31/05 23:12");
  assert.equal(times[6][3], "06/06 00:04");
  assert.equal(times[7][3], "06/06 23:56");
  assert.equal(times[11][3], "Non mesuré");
  const journal = model.consultation({ journal: true });
  assert.equal(journal[0].length, 4);
  assert.equal(journal[0][3], "Fatigue au réveil (journal)");
  assert.equal(journal[1][3], "Non");
  assert.equal(journal[3][3], "Oui");
  assert.equal(journal[7][3], "Sans réponse");
  assert.equal(journal[13][3], "Sans réponse");
  assert.equal(
    model.consultation({ times: true, journal: true })[14].join("|"),
    "14/06/2026|425|31|14/06 00:09|Oui",
  );
});

test("downloads preserve a single line per morning and quote CSV fields", () => {
  const rows = [
    ['A;B, "C"', "un\r\ndeux\ttrois\u2028quatre"],
    ["éveil", 0],
  ];
  assert.equal(model.plainText(rows), 'A;B, "C" | un deux trois quatre\néveil | 0\n');
  assert.equal(model.csv(rows), '"A;B, ""C""";"un deux trois quatre"\r\n"éveil";"0"\r\n');
});

test("CSV neutralizes spreadsheet formulas after spaces, control characters or BOM", () => {
  for (const prefix of ["=", "+", "-", "@", "＝", "＋", "－", "＠"]) {
    assert.equal(model.csv([[" \t\ufeff" + prefix + "1"]]), "\"'" + prefix + '1"\r\n');
  }
});

// Minimal browser boundary. No disk writes, native print dialogs or network.
function openPage() {
  const events = [];
  const downloads = [];
  const element = () => ({
    children: [],
    dataset: {},
    focus() {},
    append(...items) {
      this.children.push(...items);
    },
    replaceChildren(...items) {
      this.children = items;
    },
    click() {
      this.onclick?.();
    },
  });
  const page = Object.fromEntries(
    [...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => [id, element()]),
  );
  const browser = {
    document: {
      getElementById: (id) => page[id],
      createElement(tag) {
        if (tag !== "a") return element();
        return {
          click() {
            events.push(this.download, this.href);
          },
        };
      },
    },
    Blob,
    URL: {
      createObjectURL(blob) {
        downloads.push(blob);
        return "blob:local";
      },
      revokeObjectURL(url) {
        events.push("revoked", url);
      },
    },
    window: {
      print() {
        events.push("print");
      },
    },
    setTimeout(callback) {
      callback();
    },
  };
  runInNewContext(scripts.join("\n"), browser);
  return { page, events, downloads, browser };
}

test("unreviewed output and cancellation never print or prepare files", () => {
  const { page, events, downloads } = openPage();
  assert.equal(page.times.checked, false);
  assert.equal(page.journal.checked, false);
  page.print.click();
  page.txt.click();
  page.csv.click();
  page.journal.checked = true;
  page.preview.click();
  assert.equal(page.review.hidden, false);
  page.cancel.click();
  assert.equal(page.review.hidden, true);
  assert.equal(page.report.children.length, 0);
  assert.equal(page.journal.checked, false);
  page.print.click();
  page.csv.click();
  assert.deepEqual(events, []);
  assert.deepEqual(downloads, []);
});

test("print, text and CSV use only the last reviewed columns and release temporary URLs", async () => {
  const { page, events, downloads } = openPage();
  page.journal.checked = true;
  page.preview.click();
  const content = (element) => [element.textContent, ...element.children.map(content)].join(" ");
  assert.match(content(page.report), /Fatigue au réveil/);
  page.edit.click();
  assert.equal(page.journal.checked, true);
  assert.equal(page.report.children.length, 0);
  page.txt.click();
  page.journal.checked = false;
  page.times.checked = true;
  page.preview.click();
  assert.match(content(page.report), /31\/05 23:12/);
  assert.doesNotMatch(content(page.report), /journal|Fatigue|Sans réponse/);
  assert.deepEqual(events, []);
  page.print.click();
  page.txt.click();
  page.csv.click();
  assert.deepEqual(events, [
    "print",
    "releve.txt",
    "blob:local",
    "revoked",
    "blob:local",
    "releve.csv",
    "blob:local",
    "revoked",
    "blob:local",
  ]);
  const text = await downloads[0].text();
  const csv = await downloads[1].text();
  assert.match(text, /01\/06\/2026 \| 420 \| 22 \| 31\/05 23:12/);
  assert.match(csv, /"01\/06\/2026";"420";"22";"31\/05 23:12"/);
  assert.doesNotMatch(text + csv, /journal|Fatigue|Sans réponse/);
  assert.equal(csv.trimEnd().split("\r\n").length, 15);
});

for (const [times, journal] of [
  [false, false],
  [true, false],
  [false, true],
  [true, true],
]) {
  test(`TXT and CSV match the reviewed selection (times=${times}, journal=${journal})`, async () => {
    const { page, downloads } = openPage();
    page.times.checked = times;
    page.journal.checked = journal;
    page.preview.click();
    page.txt.click();
    page.csv.click();

    assert.equal(downloads.length, 2);
    const selected = [true, true, true, times, journal];
    const rows = model
      .consultation({ times: true, journal: true })
      .map((row) => row.filter((_, index) => selected[index]));
    const text = rows.map((row) => row.join(" | ") + "\n").join("");
    const csv = rows.map((row) => '"' + row.join('";"') + '"\r\n').join("");
    assert.deepEqual(await downloads[0].bytes(), new TextEncoder().encode(text));
    const bytes = await downloads[1].bytes();
    assert.deepEqual(bytes.subarray(0, 3), Uint8Array.of(0xef, 0xbb, 0xbf));
    assert.deepEqual(bytes.slice(3), new TextEncoder().encode(csv));
  });
}

test("a failed browser download releases its URL and a restored page starts fresh", () => {
  const { page, events, browser } = openPage();
  page.times.checked = true;
  page.preview.click();
  browser.document.createElement = () => ({
    click() {
      throw new Error("blocked");
    },
  });
  page.csv.click();
  assert.deepEqual(events, ["revoked", "blob:local"]);
  assert.match(page.error.textContent, /Impossible/);
  browser.window.onpageshow();
  assert.equal(page.report.children.length, 0);
  assert.equal(page.times.checked, false);
  assert.equal(page.error.textContent, "");
});
