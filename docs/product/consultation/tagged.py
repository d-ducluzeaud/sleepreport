"""Write the logical structure and page streams of the static consultation PDFs."""
from contextlib import contextmanager, nullcontext

from pypdf import PdfWriter
from pypdf.generic import (
    ArrayObject, BooleanObject, DecodedStreamObject,
    NameObject, NumberObject, TextStringObject,
)

from fonts import dictionary, font_resources

# Millimetres to PDF points.
A4 = (210 * 72 / 25.4, 297 * 72 / 25.4)


class TaggedCanvas:
    def __init__(self, path, title):
        self.path = path
        self.writer = PdfWriter()
        self.writer.pdf_header = "%PDF-1.7"
        self.writer.add_metadata({"/Title": title, "/Author": "SleepReport", "/Creator": "SleepReport"})
        self.fonts = font_resources(self.writer)
        self.tree = dictionary(Type=NameObject("/StructTreeRoot"), K=ArrayObject())
        self.writer.root_object.update(dictionary(
            Lang=TextStringObject("fr-FR"), MarkInfo=dictionary(Marked=BooleanObject(True)),
            StructTreeRoot=self.writer._add_object(self.tree),
        ))
        self.parent = self.tree
        self.document = self._child("Document")
        self.page_parents = ArrayObject()
        self.ids = {}
        self.marked = False

    def _child(self, role, **attributes):
        element = dictionary(
            Type=NameObject("/StructElem"), S=NameObject("/" + role),
            P=self.parent.indirect_reference, K=ArrayObject(), **attributes,
        )
        # Parent/child links require indirect references in both directions.
        self.parent["/K"].append(self.writer._add_object(element))
        return element

    def section(self, bookmark=None):
        self.page = self.writer.add_blank_page(width=round(A4[0], 4), height=round(A4[1], 4))
        if bookmark is not None:
            self.writer.add_outline_item(title=bookmark, page_number=self.page)
        self.parent = self.document
        self.parent = self._child("Sect")
        self.owners = ArrayObject()
        self.commands = []

    def emit(self, command):
        self.commands.append(command)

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
            self.emit("/Artifact BMC")
        else:
            mcid = NumberObject(len(self.owners))
            node = self._child(role, Pg=self.page.indirect_reference, **attributes)
            node[NameObject("/K")] = mcid
            self.owners.append(node.indirect_reference)
            if "ID" in attributes:
                self.ids[attributes["ID"]] = node.indirect_reference
            self.emit(f"/{role} <</MCID {mcid}>> BDC")
        self.marked = True
        try:
            yield
        finally:
            self.marked = False
            self.emit("EMC")

    def drawing(self, role):
        return nullcontext() if self.marked else self.mark(role)

    def paragraph(self, lines):
        return self.mark("P", ActualText=TextStringObject(" ".join(lines)))

    def figure(self, text):
        return self.mark("Figure", Alt=TextStringObject(text))

    @contextmanager
    def row(self):
        row = len(self.parent["/K"])
        heading = row == 0
        with self.group("TR"):
            # One table per page. Header IDs are unique across the full document.
            prefix = f"p{len(self.writer.pages)}-"

            def cell(actual=None):
                column = len(self.parent["/K"])
                attrs = dictionary(O=NameObject("/Table"))
                options = {"A": attrs}
                if actual is not None:
                    options["ActualText"] = TextStringObject(actual)
                column_id = TextStringObject(f"{prefix}c{column}")
                row_id = TextStringObject(f"{prefix}r{row}")
                if heading or column == 0:
                    attrs[NameObject("/Scope")] = NameObject("/Column" if heading else "/Row")
                    return self.mark("TH", ID=column_id if heading else row_id, **options)
                attrs[NameObject("/Headers")] = ArrayObject([column_id, row_id])
                return self.mark("TD", **options)

            yield cell

    def end_page(self):
        index = NumberObject(len(self.page_parents) // 2)
        self.page.update(dictionary(
            Resources=dictionary(Font=self.fonts), StructParents=index, Tabs=NameObject("/S"),
        ))
        self.page_parents.extend([index, self.owners])
        stream = DecodedStreamObject()
        stream.set_data("\n".join(self.commands).encode("ascii"))
        self.page.replace_contents(stream.flate_encode())

    def save(self):
        self.tree.update(dictionary(
            ParentTree=dictionary(Nums=self.page_parents),
            ParentTreeNextKey=NumberObject(len(self.page_parents) // 2),
        ))
        if self.ids:
            names = ArrayObject()
            for name, ref in sorted(self.ids.items()):
                names.extend([name, ref])
            self.tree[NameObject("/IDTree")] = dictionary(Names=names)
        self.writer.write(self.path)
