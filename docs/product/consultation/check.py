"""Regression checks for the fixed June study, independent of render.py's maths."""
import shutil
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from pypdf import PdfReader
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase.pdfmetrics import stringWidth

from render import NIGHTS, TIRED

ROOT = Path(__file__).resolve().parent
FILES = ("A-synthese.pdf", "B-agenda.pdf", "C-comparaison.pdf")


def averages(rows):
    # Round each mean independently, including wake time, half up.
    nights = [(*row, sum(row)) for row in rows if row is not None]
    count = len(nights)
    return tuple((2 * sum(values) + count) // (2 * count) for values in zip(*nights))


def clock(minutes):
    hour, minute = divmod(22 * 60 + minutes, 60)
    return f"{hour % 24:02} h {minute:02}"


class Consultation(unittest.TestCase):
    def test_scenario(self):
        self.assertEqual(len(NIGHTS), 14)
        self.assertEqual([i for i, t in enumerate(NIGHTS, 1) if t is None], [4, 11])
        self.assertEqual(averages(NIGHTS), (103, 416, 27, 546))
        self.assertEqual(averages(NIGHTS[:7]), (94, 430, 21, 545))
        self.assertEqual(averages(NIGHTS[7:]), (112, 402, 32, 546))
        self.assertEqual(len(TIRED), 10)
        for start, expected in [(1, 2), (8, 4)]:
            answers = [TIRED[i] for i in range(start, start + 7) if i in TIRED]
            self.assertEqual((len(answers), sum(answers)), (5, expected))

    def test_copyable_brief(self):
        text = " ".join(PdfReader(ROOT / FILES[0]).pages[0].extract_text().split())
        excerpt = text.split("TEXTE À REPRENDRE DANS LE DOSSIER ")[1].split(" Scénario fictif")[0]
        self.assertEqual(excerpt,
                         "Données simulées du 1er au 14 juin 2026. 12 nuits sur 14 sont complètes. "
                         "Sommeil moyen de 6 h 56 par nuit, avec 27 min d’éveil cumulé. La moyenne "
                         "passe de 7 h 10 à 6 h 42. Fatigue au réveil signalée 6 matins sur 10 renseignés. "
                         "Aucune conclusion diagnostique.")

    def test_cumulative_wake(self):
        text = " ".join(PdfReader(ROOT / FILES[2]).pages[0].extract_text().split())
        self.assertIn("le temps d’éveil cumulé par nuit augmente", text)
        self.assertNotIn("les éveils plus longs", text)

    def test_selectable_text(self):
        brief, diary, trends = [
            " ".join(PdfReader(ROOT / file).pages[0].extract_text().split())
            for file in FILES
        ]
        for text in (brief, diary, trends):
            self.assertIn("DONNÉES SIMULÉES", text)
            self.assertIn("1–14 juin 2026 / Paris", text)
            self.assertIn("12 nuits complètes sur 14 · Les 4 et 11 juin sont sans mesure.", text)
            self.assertIn("Aucune conclusion diagnostique.", text)
        self.assertIn("6 h 56 12 nuits avec mesure complète 28 min de moins par nuit "
                      "la deuxième semaine 7 h 10 puis 6 h 42, sur 6 nuits complètes chaque semaine.", brief)
        self.assertIn("Endormissement moyen 23 h 43 Réveil moyen 07 h 06 Éveil nocturne moyen 27 min", brief)
        self.assertIn("1 2 3 n.d. 4 5 6 7 8 9 10 n.d. 11 12 13 14", brief)
        self.assertIn("6 fois sur 10 réponses. Quatre matins sans réponse.", brief)
        self.assertIn("Moyenne des 12 nuits complètes 6 h 56 27 min", diary)
        self.assertIn("Sommeil moyen de 7 h 10 puis 6 h 42. Fatigue signalée 6 matins sur 10 renseignés.", diary)
        self.assertIn("6 nuits complètes par semaine", trends)
        self.assertIn("01–07 JUIN 7 h 10 Sommeil moyen par nuit 08–14 JUIN 6 h 42", trends)
        self.assertIn("Endormissement 23 h 34 23 h 52 +18 min Réveil 07 h 05 07 h 06 +1 min "
                      "Éveil cumulé par nuit 21 min 32 min +11 min Sommeil 7 h 10 6 h 42 −28 min", trends)
        self.assertIn("Fatigue signalée 2 fois sur 5 réponses la première semaine, puis 4 fois sur 5.", trends)

        durations = []
        days = "Lun. Mar. Mer. Jeu. Ven. Sam. Dim.".split()
        for day, night in enumerate(NIGHTS, 1):
            values = "Sans mesure – –"
            duration = "–"
            if night:
                onset, asleep, awake = night
                duration = "%d h %02d" % divmod(asleep, 60)
                values = f"{clock(onset)} {clock(sum(night))} {duration} {awake} min"
            durations.append(duration)
            tired = {True: "Oui", False: "Non", None: "–"}[TIRED.get(day)]
            self.assertIn(f"{days[(day-1) % 7]} {day} {values} {tired}", diary)
        for i, weekday in enumerate(days):
            self.assertIn(f"{weekday} {durations[i]} {durations[i+7]}", trends)

    def test_layout(self):
        with TemporaryDirectory() as tmp:
            for source in ("render.py", "scenario.py", "tagged.py"):
                shutil.copy(ROOT / source, tmp)
            subprocess.run([sys.executable, "-B", "render.py"], cwd=tmp, check=True)
            for file in FILES:
                with self.subTest(file=file):
                    page, = PdfReader(ROOT / file).pages
                    rebuilt, = PdfReader(Path(tmp) / file).pages
                    self.assertEqual(page.get_contents().get_data(), rebuilt.get_contents().get_data())
                    inspect_layout(self, page)


def inspect_layout(self, page):
    self.assertAlmostEqual(float(page.mediabox.width), A4[0], places=3)
    self.assertAlmostEqual(float(page.mediabox.height), A4[1], places=3)
    boxes = []

    def inspect(text, cm, tm, font, size):
        if not text.strip():
            return
        face = "B" if "Bold" in font["/BaseFont"] else "V"
        x, y = tm[4:]
        end = x + stringWidth(text.rstrip(), face, size)
        self.assertTrue(30 < x < end < A4[0] - 30, text)
        self.assertTrue(30 < y < A4[1] - size, text)
        for left, right, baseline, previous in boxes:
            if abs(y - baseline) < size and x < right and end > left:
                self.fail(f"Text overlap: {previous} / {text}")
        boxes.append((x, end, y, text))

    page.extract_text(visitor_text=inspect)
    self.assertGreater(len(boxes), 30)


if __name__ == "__main__":
    unittest.main()
