"""Inspect the logical structure and its links to the actual page content."""
import shutil
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from pypdf import PdfReader
from pypdf.generic import NameObject, TextStringObject

from check import ROOT, FILES, clock, inspect_layout
from period_data import blocks, DAYS, window
from test_periods import AGENDA, EXCERPTS, REPORT, TABLE, duration

REPORTS = {**dict.fromkeys(FILES, 1), f"periodes/{REPORT}": 4, f"periodes/{AGENDA}": 12}


def children(node):
    return [child.get_object() for child in node["/K"]]


def text_bytes(args, op):
    parts = [args[0]] if op == b"Tj" else args[0]
    return b"".join(part.original_bytes for part in parts if isinstance(part, (str, bytes)))


class TaggedReports(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rebuilt = Path(cls.enterClassContext(TemporaryDirectory()))
        # No previously rendered reports or system fonts are needed as inputs.
        for source in ("render.py", "scenario.py", "tagged.py", "fonts.py", "period_data.py", "periods.py"):
            shutil.copy(ROOT / source, cls.rebuilt)
        shutil.copytree(ROOT / "fonts", cls.rebuilt / "fonts")
        for script in ("render.py", "periods.py"):
            subprocess.run([sys.executable, "-B", script], cwd=cls.rebuilt, check=True)

    def test_metadata_and_embedded_fonts(self):
        titles = {
            FILES[0]: "Synthèse du sommeil | SleepReport • Données simulées",
            FILES[1]: "Agenda des nuits | SleepReport • Données simulées",
            FILES[2]: "Deux semaines en regard | SleepReport • Données simulées",
            f"periodes/{AGENDA}": "SleepReport • 365 matins simulés",
            f"periodes/{REPORT}": "SleepReport • Quatre périodes • Données simulées",
        }
        for path, title in titles.items():
            for source in (ROOT, self.rebuilt):
                with self.subTest(path=path, source=source):
                    reader = PdfReader(source / path, strict=True)
                    self.assertEqual(reader.metadata.title, title)
                    self.assertEqual(reader.metadata.creator, "SleepReport")
                    self.assertEqual(reader.metadata.author, "SleepReport")
                    for page in reader.pages:
                        fonts = page["/Resources"]["/Font"]
                        self.assertEqual(set(fonts), {"/V", "/B"})
                        for face in fonts:
                            self.assertEqual(fonts[face]["/Subtype"], "/TrueType")
                            self.assertTrue(fonts[face]["/FontDescriptor"]["/FontFile2"].get_data())
                            self.assertTrue(fonts[face]["/ToUnicode"].get_data())

    def test_chart_bars_match_measured_nights(self):
        # Check the painted paths independently of the text alternative.
        for source in (ROOT, self.rebuilt):
            page = PdfReader(source / FILES[0]).pages[0]
            heights = []
            in_chart = False
            for args, op in page.get_contents().operations:
                if op == b"BDC":
                    in_chart = args[0] == "/Figure"
                elif op == b"EMC":
                    in_chart = False
                elif in_chart and op == b"m":
                    ys = [args[1]]
                elif in_chart and op in (b"l", b"c"):
                    ys.extend(args[1::2])
                elif in_chart and op in (b"f", b"f*"):
                    heights.append(max(ys) - min(ys))
            measured = [day.sleep for day in window(14) if day.sleep is not None]
            self.assertEqual(len(heights), len(measured))
            for height, minutes in zip(heights, measured):
                self.assertAlmostEqual(height, minutes * 13.5 / 60, places=3)

    def test_period_files(self):
        for name in (TABLE, EXCERPTS):
            path = Path("periodes") / name
            self.assertEqual((self.rebuilt / path).read_bytes(), (ROOT / path).read_bytes())

    def test_layout(self):
        for path in REPORTS:
            with self.subTest(path=path):
                saved, rebuilt = PdfReader(ROOT / path), PdfReader(self.rebuilt / path)
                for page, new_page in zip(saved.pages, rebuilt.pages, strict=True):
                    self.assertEqual(page.get_contents().get_data(), new_page.get_contents().get_data())
                    inspect_layout(self, page)
                    inspect_layout(self, new_page)

    def test_agenda_year_and_coverage_are_separated(self):
        for source in (ROOT, self.rebuilt):
            reader = PdfReader(source / "periodes" / AGENDA)
            for page, rows in zip(reader.pages, blocks(DAYS), strict=True):
                day = rows[0].day
                with self.subTest(source=source, month=day):
                    count = sum(row.sleep is not None for row in rows)
                    coverage = f"{count} nuits sur {len(rows)}" if count else "Aucune nuit"
                    # PDFKit can concatenate the heading and coverage. Read the
                    # glyphs directly, without spaces inferred from the layout.
                    header = []
                    for args, op in page.get_contents().operations:
                        if op == b"BDC" and args[0] == "/TH":
                            break
                        if op in (b"Tj", b"TJ"):
                            header.append(text_bytes(args, op))
                    self.assertIn(f"{day.year} {coverage} ".encode("ascii"), b"".join(header))

    def test_reading_order(self):
        for path, count in REPORTS.items():
            for source in (ROOT, self.rebuilt):
                with self.subTest(path=path, source=source):
                    self.check_document(PdfReader(source / path, strict=True), path, count)

    def test_rebuilt_alternatives(self):
        # Even a partial change to an alternative can leave all drawing commands intact.
        def alternatives(node):
            yield node.get("/S"), node.get("/ActualText"), node.get("/Alt")
            if not isinstance(node["/K"], int):
                for child in children(node):
                    yield from alternatives(child)

        for path in REPORTS:
            with self.subTest(path=path):
                saved, rebuilt = PdfReader(ROOT / path), PdfReader(self.rebuilt / path)
                for original, new in zip(alternatives(saved.root_object["/StructTreeRoot"]),
                                         alternatives(rebuilt.root_object["/StructTreeRoot"]), strict=True):
                    self.assertEqual(original, new)

    def test_chart_rejects_reversed_and_repeated_dates(self):
        path = f"periodes/{REPORT}"
        reader = PdfReader(ROOT / path)
        doc, = children(reader.root_object["/StructTreeRoot"])
        section = children(doc)[1]
        figure, = [node for node in children(section) if node["/S"] == "/Figure"]
        title, *days = figure["/Alt"].removesuffix(".").split(". ")
        for case, entries in (("reversed", days[::-1]), ("repeated", days + [days[3]])):
            with self.subTest(case=case):
                figure[NameObject("/Alt")] = TextStringObject(". ".join([title, *entries]) + ".")
                with self.assertRaises(AssertionError):
                    self.check_charts(section, path, 1)

    def check_document(self, reader, path, count):
        if path.startswith("periodes/"):
            self.assertEqual(len(reader.outline), count)
            self.assertEqual([reader.get_destination_page_number(d) for d in reader.outline],
                             list(range(count)))
        catalog = reader.root_object
        self.assertEqual(catalog.get("/Lang"), "fr-FR")
        self.assertTrue(catalog["/MarkInfo"]["/Marked"].value)
        tree = catalog["/StructTreeRoot"]
        doc, = children(tree)
        self.assertEqual(doc["/S"], "/Document")
        self.assertEqual(doc.raw_get("/P"), tree.indirect_reference)
        parents = tree["/ParentTree"]["/Nums"]
        self.assertEqual(parents[::2], list(range(count)))
        self.assertEqual(len(children(doc)), count)
        for i, (page, section) in enumerate(zip(reader.pages, children(doc), strict=True)):
            with self.subTest(page=i + 1):
                self.assertEqual(page["/StructParents"], i)
                self.assertEqual(page["/Tabs"], "/S")
                self.assertEqual(section["/S"], "/Sect")
                self.assertEqual(section.raw_get("/P"), doc.indirect_reference)
                self.check_page(page, section, parents[2 * i + 1])
                self.check_tables(tree, section, path, i)
                self.check_charts(section, path, i)

    def check_page(self, page, section, parents):
        leaves = []

        def walk(parent):
            for node in children(parent):
                self.assertEqual(node["/Type"], "/StructElem")
                self.assertEqual(node.raw_get("/P"), parent.indirect_reference)
                if isinstance(node["/K"], int):
                    self.assertEqual(node.raw_get("/Pg"), page.indirect_reference)
                    self.assertEqual(node["/K"], len(leaves))
                    leaves.append(node)
                else:
                    walk(node)

        walk(section)
        self.assertEqual(parents, [node.indirect_reference for node in leaves])
        roles = [node["/S"] for node in leaves]
        self.assertEqual(roles.count("/H1"), 1)
        self.assertIn("/P", roles)
        self.assertEqual(roles[-1], "/P")
        marked = []
        active = None
        artifacts = 0
        for args, op in page.get_contents().operations:
            if op in (b"BDC", b"BMC"):
                self.assertIsNone(active)
                active = args[0]
                previous = b""
                if active == "/Artifact":
                    artifacts += 1
                else:
                    self.assertEqual(args[1]["/MCID"], len(marked))
                    marked.append(active)
            elif op == b"EMC":
                self.assertIsNotNone(active)
                active = None
            elif op in (b"Tj", b"TJ", b"f", b"f*", b"S"):
                self.assertIsNotNone(active)
                if op in (b"Tj", b"TJ"):
                    self.assertNotEqual(active, "/Artifact")
                    # Poppler concatenates glyphs within one MCID without inferring
                    # spaces from layout. WinAnsi encodes space as ASCII 32.
                    fragment = text_bytes(args, op)
                    if previous and fragment:
                        self.assertTrue(previous.endswith(b" ") or fragment.startswith(b" "),
                                        (active, previous, fragment))
                    if fragment:
                        previous = fragment
        self.assertIsNone(active)
        self.assertGreater(artifacts, 0)
        self.assertEqual(marked, roles)
        text = " ".join(page.extract_text().split())
        self.assertTrue(text.endswith(("1 sur 1", "/ 4", "/ 12")))
        self.assertIn("Aucune conclusion diagnostique.", text[-120:])
        if "POUR LE DOSSIER" in text or "DANS LE DOSSIER" in text:
            footer = " Source fictive." if "POUR LE DOSSIER" in text else " Scénario fictif"
            copied = text[text.index("Données simulées"):].split(footer)[0]
            self.assertEqual(leaves[-4]["/S"], "/P")
            self.assertEqual(leaves[-4]["/ActualText"], copied)

    def check_tables(self, tree, section, path, i):
        tables = [node for node in children(section) if node["/S"] == "/Table"]
        if path == FILES[1]:
            height, width = 14, 5
        elif path == FILES[2]:
            height, width = 4, 4
        elif path.endswith(REPORT):
            height, width = [2, 6, 6, 12][i], 7
        elif path.endswith(AGENDA):
            height, width = len(blocks(DAYS)[i]), 6
        else:
            self.assertFalse(tables)
            return
        table, = tables
        ids = tree["/IDTree"]["/Names"]
        self.assertEqual(ids[::2], sorted(set(ids[::2])))
        index = dict(zip(ids[::2], ids[1::2]))
        rows = children(table)
        self.assertEqual(len(rows), height + 1)
        columns = children(rows[0])
        if path == FILES[1]:
            self.assertEqual(columns[1]["/ActualText"], "Endormissement et réveil final")
            for day, row in zip(window(14), rows[1:], strict=True):
                if day.sleep is not None:
                    self.assertEqual(children(row)[1]["/ActualText"],
                                     f"De {clock(day.offset)} à {clock(day.wake)}")
        for r, row in enumerate(rows):
            self.assertEqual(row["/S"], "/TR")
            cells = children(row)
            self.assertEqual(len(cells), width)
            for col, cell in enumerate(cells):
                attrs = cell["/A"]
                self.assertEqual(attrs["/O"], "/Table")
                if not r or not col:
                    self.assertEqual(cell["/S"], "/TH")
                    self.assertEqual(attrs["/Scope"], "/Row" if r else "/Column")
                    self.assertEqual(index[cell["/ID"]], cell.indirect_reference)
                else:
                    self.assertEqual(cell["/S"], "/TD")
                    self.assertCountEqual(attrs["/Headers"], [columns[col]["/ID"], cells[0]["/ID"]])

    def check_charts(self, section, path, i):
        figures = [node for node in children(section) if node["/S"] == "/Figure"]
        if path in (FILES[0], FILES[2]) or (path.endswith(REPORT) and i < 2):
            figure, = figures
            june = [row for row in DAYS if row.day.month == 6]
            count = 30 if i else 14
            expected = ["Sommeil par date de réveil en juin 2026."]
            for row in june[:count]:
                value = duration(row.sleep) if row.sleep is not None else "sans mesure"
                expected.append(f"{row.day.day} juin, {value}.")
            self.assertEqual(figure["/Alt"], " ".join(expected))
        else:
            self.assertFalse(figures)


if __name__ == "__main__":
    unittest.main()
