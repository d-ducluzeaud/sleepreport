"""Inspect the logical structure and its links to the actual page content."""
import unittest

from pypdf import PdfReader

from check import ROOT, FILES, clock
from period_data import blocks, DAYS, window
from test_periods import AGENDA, REPORT, duration


def children(node):
    return [child.get_object() for child in node["/K"]]


class TaggedReports(unittest.TestCase):
    def test_reading_order(self):
        for path, count in [(FILES[0], 1), (FILES[1], 1), (FILES[2], 1),
                            ("periodes/" + REPORT, 4), ("periodes/" + AGENDA, 12)]:
            with self.subTest(path=path):
                reader = PdfReader(ROOT / path, strict=True)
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
            rows = window(30 if i else 14)
            for row in rows:
                value = duration(row.sleep) if row.sleep is not None else "sans mesure"
                self.assertIn(f"{row.day.day} juin, {value}.", figure["/Alt"])
        else:
            self.assertFalse(figures)


if __name__ == "__main__":
    unittest.main()
