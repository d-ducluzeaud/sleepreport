"""Small tagged-PDF layer for these static ReportLab drawings."""
from contextlib import contextmanager, nullcontext

from reportlab.pdfbase.pdfdoc import PDFArray, PDFDictionary, PDFName, PDFString, PDFtrue
from reportlab.pdfgen.canvas import Canvas


class TaggedCanvas(Canvas):
    def __init__(self, path, **options):
        super().__init__(path, pdfVersion=(1, 7), lang="fr-FR", **options)
        self.tree = PDFDictionary({"Type": PDFName("StructTreeRoot"), "K": PDFArray([])})
        self._doc.Catalog.StructTreeRoot = self.tree
        self._doc.Catalog.MarkInfo = PDFDictionary({"Marked": PDFtrue})
        self.parent = self.tree
        self.document = self._child("Document")
        self.page_parents = []
        self.ids = {}
        self.marked = False

    def _child(self, role, **attributes):
        element = PDFDictionary({
            "Type": PDFName("StructElem"), "S": PDFName(role),
            "P": self._doc.Reference(self.parent), "K": PDFArray([]), **attributes,
        })
        self.parent["K"].sequence.append(self._doc.Reference(element))
        return element

    def section(self):
        self.parent = self.document
        self.parent = self._child("Sect")
        self.owners = []

    @contextmanager
    def group(self, role):
        previous = self.parent
        self.parent = self._child(role)
        try:
            yield
        finally:
            self.parent = previous

    @contextmanager
    def mark(self, role, **attributes):
        # A figure or multi-line paragraph owns the complete drawing sequence.
        if self.marked:
            raise ValueError("Nested marked content")
        if role == "Artifact":
            self.addLiteral("/Artifact BMC")
        else:
            mcid = len(self.owners)
            node = self._child(role, Pg=self._doc.thisPageRef(), **attributes)
            node["K"] = mcid
            ref = self._doc.Reference(node)
            self.owners.append(ref)
            if "ID" in attributes:
                self.ids[attributes["ID"].s] = ref
            self.addLiteral(f"/{role} <</MCID {mcid}>> BDC")
        self.marked = True
        try:
            yield
        finally:
            self.marked = False
            self.addLiteral("EMC")

    def drawing(self, role):
        return nullcontext() if self.marked else self.mark(role)

    def paragraph(self, lines):
        return self.mark("P", ActualText=PDFString(" ".join(lines)))

    def figure(self, text):
        return self.mark("Figure", Alt=PDFString(text))

    @contextmanager
    def row(self):
        row = len(self.parent["K"].sequence)
        heading = row == 0
        with self.group("TR"):
            # One table per page. Header IDs are unique across the full document.
            prefix = f"p{self.getPageNumber()}-"

            def cell(actual=None):
                column = len(self.parent["K"].sequence)
                attrs = PDFDictionary({"O": PDFName("Table")})
                options = {"A": attrs}
                if actual is not None:
                    options["ActualText"] = PDFString(actual)
                column_id = PDFString(f"{prefix}c{column}")
                row_id = PDFString(f"{prefix}r{row}")
                if heading or column == 0:
                    attrs["Scope"] = PDFName("Column" if heading else "Row")
                    return self.mark("TH", ID=column_id if heading else row_id, **options)
                attrs["Headers"] = PDFArray([column_id, row_id])
                return self.mark("TD", **options)

            yield cell

    def showPage(self):
        super().showPage()
        # ReportLab's page field list omits these entries. Extend this page only.
        page = self._doc.Pages.pages[-1]
        page.__NoDefault__ = [*page.__NoDefault__, "StructParents", "Tabs"]
        page.StructParents = len(self.page_parents) // 2
        page.Tabs = PDFName("S")
        self.page_parents.extend([page.StructParents, PDFArray(self.owners)])

    def save(self):
        self.tree["ParentTree"] = PDFDictionary({"Nums": PDFArray(self.page_parents)})
        self.tree["ParentTreeNextKey"] = len(self.page_parents) // 2
        if self.ids:
            names = []
            for name, ref in sorted(self.ids.items()):
                names.extend([PDFString(name), ref])
            self.tree["IDTree"] = PDFDictionary({"Names": PDFArray(names)})
        super().save()
