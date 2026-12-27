"""Embedded Bitstream Vera faces for the synthetic, vector-only reports."""
from pathlib import Path

from pypdf.generic import (
    ArrayObject, DecodedStreamObject, DictionaryObject, FloatObject,
    NameObject, NumberObject,
)

ROOT = Path(__file__).resolve().parent / "fonts"
FACES = {"V": "Vera", "B": "VeraBd"}
# Advance widths in the original TrueType units, starting at character 32.
WIDTHS = {key: tuple(map(int, (ROOT / f"{stem}.widths").read_text().split()))
          for key, stem in FACES.items()}


def encode_text(text, face):
    # WinAnsi lacks the mathematical minus. Assign it one unused code and
    # describe it both to the renderer (/Differences) and to readers (/ToUnicode).
    if "\x7f" in text:
        raise ValueError("Unexpected control character")
    data = text.replace("−", "\x7f").encode("cp1252")
    if any(code < 32 or not WIDTHS[face][code - 32] for code in data):
        raise ValueError("Unsupported report glyph")
    return data


def string_width(text, face, size):
    return sum(WIDTHS[face][code - 32] for code in encode_text(text, face)) * size / 2048


def dictionary(**fields):
    return DictionaryObject({NameObject("/" + key): value for key, value in fields.items()})


def unicode_map():
    lines = ["/CIDInit /ProcSet findresource begin", "12 dict begin", "begincmap",
             "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def",
             "/CMapName /SleepReportUnicode def", "/CMapType 2 def",
             "1 begincodespacerange", "<00> <FF>", "endcodespacerange"]
    # A CMap block may contain at most 100 entries.
    for start in range(32, 256, 96):
        mappings = []
        for code in range(start, min(start + 96, 256)):
            char = "−" if code == 127 else bytes([code]).decode("cp1252", "ignore")
            if char:
                mappings.append(f"<{code:02X}> <{ord(char):04X}>")
        lines.extend([f"{len(mappings)} beginbfchar", *mappings, "endbfchar"])
    lines.extend(["endcmap", "CMapName currentdict /CMap defineresource pop", "end", "end"])
    return "\n".join(lines).encode("ascii")


def font_resources(writer):
    cmap = DecodedStreamObject()
    cmap.set_data(unicode_map())
    to_unicode = writer._add_object(cmap.flate_encode())
    fonts = DictionaryObject()
    for face, stem in FACES.items():
        bold = face == "B"
        name = NameObject("/BitstreamVeraSans-Bold" if bold else "/BitstreamVeraSans-Roman")
        data = (ROOT / f"{stem}.ttf").read_bytes()
        stream = DecodedStreamObject()
        stream.set_data(data)
        embedded = stream.flate_encode()
        embedded[NameObject("/Length1")] = NumberObject(len(data))
        bounds = (-200, -236, 1417, 929) if bold else (-184, -236, 1288, 929)
        descriptor = dictionary(
            Type=NameObject("/FontDescriptor"), FontName=name, Flags=NumberObject(32),
            FontBBox=ArrayObject(map(NumberObject, bounds)), ItalicAngle=NumberObject(0),
            Ascent=NumberObject(760), Descent=NumberObject(-240), CapHeight=NumberObject(760),
            StemV=NumberObject(165 if bold else 87), FontFile2=writer._add_object(embedded),
        )
        encoding = dictionary(Type=NameObject("/Encoding"), BaseEncoding=NameObject("/WinAnsiEncoding"),
                              Differences=ArrayObject([NumberObject(127), NameObject("/minus")]))
        font = dictionary(
            Type=NameObject("/Font"), Subtype=NameObject("/TrueType"), BaseFont=name,
            Encoding=encoding, FirstChar=NumberObject(32), LastChar=NumberObject(255),
            Widths=ArrayObject(FloatObject(w * 1000 / 2048) for w in WIDTHS[face]),
            FontDescriptor=writer._add_object(descriptor), ToUnicode=to_unicode,
        )
        fonts[NameObject("/" + face)] = writer._add_object(font)
    return fonts
