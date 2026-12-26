"""Cross-check the static handoffs against the simulated calendar and each other."""
import csv
import unittest
from datetime import date, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

from pypdf import PdfReader

from check import clock, inspect_layout
from period_data import DAYS, Day, blocks, stats, window
from periods import export
from scenario import NIGHTS, TIRED

ROOT = Path(__file__).resolve().parent / "periodes"
REPORT = "Rapports-4-periodes.pdf"
AGENDA = "Agenda-365.pdf"
EXCERPTS = "Extraits.txt"
TABLE = "Nuits-simulees.csv"
# Number of measured nights, sleep, wake, fatigue, onset and final wake.
EXPECTED = {
    14: (12, 416, 27, "6 / 10", 103, 546),
    30: (27, 419, 24, "10 / 20", 102, 545),
    181: (115, 425, 23, "44 / 111", 102, 551),
    365: (285, 433, 23, "86 / 203", 100, 557),
}


def duration(minutes):
    return "%d h %02d" % divmod(minutes, 60)


class Periods(unittest.TestCase):
    def test_calendar_reuses_june(self):
        dates = [date(2025, 7, 1) + timedelta(days=i) for i in range(365)]
        self.assertEqual([x.day for x in DAYS], dates)
        for i, x in enumerate(window(14), 1):
            self.assertEqual(x.day, date(2026, 6, i))
            self.assertEqual((x.offset, x.sleep, x.awake), NIGHTS[i-1] or (None,) * 3)
            self.assertEqual(x.tired, TIRED.get(i))

    def test_gaps_are_independent(self):
        day = date(2026, 1, 1)
        self.assertEqual(stats([]), (0, None, None, "—", None, None))
        self.assertEqual(stats([Day(day, None, None, None, False)]).fatigue, "0 / 1")
        self.assertEqual(stats([Day(day, 72, 420, 0, None)]), (1, 420, 0, "—", 72, 492))
        months = {group[0].day.month: stats(group) for group in blocks(DAYS)}
        self.assertEqual(months[2], (0, None, None, "8 / 17", None, None))
        self.assertEqual(months[4].count, 2)
        self.assertEqual(months[9].fatigue, "—")

    def test_weight_by_observed_night_before_rounding(self):
        for count, expected in EXPECTED.items():
            rows = window(count)
            self.assertEqual(len(rows), count)
            self.assertEqual([x for group in blocks(rows) for x in group], rows)
            self.assertEqual(stats(rows), expected)
            n, sleep, awake, fatigue, _, _ = expected
            measured = [x for x in rows if x.sleep is not None]
            answers = [x.tired for x in rows if x.tired is not None]
            self.assertEqual(n, len(measured))
            self.assertEqual(sleep, (sum(x.sleep for x in measured) + n // 2) // n)
            self.assertEqual(awake, (sum(x.awake for x in measured) + n // 2) // n)
            self.assertEqual(fatigue, f"{sum(answers)} / {len(answers)}")

    def test_paris_clock_changes(self):
        for day, shift in [(date(2025, 10, 26), -60), (date(2026, 3, 29), 60)]:
            x = next(row for row in DAYS if row.day == day)
            self.assertEqual(x.wake, x.offset + x.sleep + x.awake + shift)

    def test_annual_agenda_matches_csv(self):
        reader = PdfReader(ROOT / AGENDA)
        self.assertEqual(len(reader.pages), 12)
        pages = [" ".join(page.extract_text().split()) for page in reader.pages]
        self.assertIn("Févr. 2026 Aucune nuit mesurée sur 28", pages[7])
        self.assertIn("Avr. 2026 2 nuits sur 30 avec mesure", pages[9])
        with (ROOT / TABLE).open(encoding="utf-8-sig", newline="") as file:
            table = list(csv.reader(file, delimiter=";"))[1:]
        for x, row in zip(DAYS, table, strict=True):
            origin, day, begin, end, sleep, awake, fatigue = row
            self.assertEqual((origin, day), ("Simulation", x.day.isoformat()))
            self.assertEqual(fatigue, {True: "Oui", False: "Non", None: ""}[x.tired])
            values = "— — — —"
            if x.sleep is None:
                self.assertFalse(any((begin, end, sleep, awake)))
            else:
                start, stop = datetime.fromisoformat(begin), datetime.fromisoformat(end)
                self.assertEqual((int(sleep), int(awake)), (x.sleep, x.awake))
                self.assertEqual(stop - start, timedelta(minutes=x.sleep + x.awake))
                self.assertEqual(stop.date(), x.day)
                self.assertEqual(start.strftime("%H h %M"), clock(x.offset))
                self.assertEqual(stop.strftime("%H h %M"), clock(x.wake))
                values = f"{clock(x.offset)} {clock(x.wake)} {duration(x.sleep)} {awake} min"
            self.assertIn(f"{day} {values} {fatigue or '—'}", pages[(x.day.month - 7) % 12])

    def test_summary_and_copyable_text(self):
        reader = PdfReader(ROOT / REPORT)
        excerpts = (ROOT / EXCERPTS).read_text(encoding="utf-8").strip().split("\n\n")
        for count, page, excerpt in zip(EXPECTED, reader.pages, excerpts, strict=True):
            n, sleep, awake, fatigue, onset, wake = EXPECTED[count]
            text = " ".join(page.extract_text().split())
            self.assertIn("DONNÉES SIMULÉES", text)
            self.assertIn("Paris · Nuits classées par date de réveil", text)
            self.assertIn(f"SOMMEIL {duration(sleep)} par nuit mesurée ÉVEIL {awake} min "
                          f"cumulé par nuit NUITS {n} / {count} avec mesure FATIGUE {fatigue}", text)
            self.assertIn(f"Endormissement à {clock(onset)} / Réveil final à {clock(wake)}", text)
            self.assertIn("Aucune conclusion diagnostique.", text)
            body = text.split("EXTRAIT POUR LE DOSSIER / SIMULATION ")[1].split(" Source fictive.")[0]
            self.assertTrue(body.startswith("Données simulées"))
            self.assertTrue(body.endswith("Aucune conclusion diagnostique."))
            self.assertEqual(" ".join(excerpt.split()), body)
            if count >= 181:
                self.assertIn("Aucune nuit mesurée en février, seulement deux en avril.", body)
                self.assertIn("Févr. 2026 0 / 28 — — — — 8 / 17", text)
                if count == 365:
                    self.assertIn("Aucune réponse au journal en septembre", body)
            else:
                positions = []

                def legend(value, cm, tm, font, size):
                    if "Échelle" in value:
                        positions.append(float(page.mediabox.height) - tm[5])

                page.extract_text(visitor_text=legend)
                self.assertEqual(len(positions), 1)
                self.assertLess(positions[0], 645)

    def test_rebuild_in_temporary_directory(self):
        with TemporaryDirectory() as tmp:
            out = Path(tmp)
            export(out)
            for name in (TABLE, EXCERPTS):
                self.assertEqual((out / name).read_bytes(), (ROOT / name).read_bytes())
            for name, count in [(AGENDA, 12), (REPORT, 4)]:
                saved, rebuilt = PdfReader(ROOT / name), PdfReader(out / name)
                self.assertEqual(len(saved.outline), count)
                self.assertEqual([saved.get_destination_page_number(d) for d in saved.outline],
                                 list(range(count)))
                for page, new_page in zip(saved.pages, rebuilt.pages, strict=True):
                    self.assertEqual(page.get_contents().get_data(), new_page.get_contents().get_data())
                    inspect_layout(self, page)


if __name__ == "__main__":
    unittest.main()
