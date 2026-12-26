"""Render four fixed consultation summaries and the monthly agenda."""
import csv
from pathlib import Path

import render as r
from period_data import DAYS, blocks, stats, window
from render import (
    clock, dot, hour, indigo, label, left, lilac, mint, muted, navy, rect,
    right, rule, rust, sand, teal, txt, white,
)

PERIODS = {
    14: ("14 jours", "1–14 juin 2026", 32),
    30: ("30 jours", "1–30 juin 2026", 25),
    181: ("6 mois", "1 janv. – 30 juin 2026", 34),
    365: ("12 mois", "1 juil. 2025 – 30 juin 2026", 24),
}
MONTHS = "janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.".split()


def month(day):
    return f"{MONTHS[day.month - 1].capitalize()} {day.year}"


def header(name, category, ink):
    r.c.section()
    r.c.bookmarkPage(name)
    r.c.addOutlineEntry(name, name)
    dot(49, 39, 11, ink)
    dot(54, 35, 9, white)
    dot(56, 38, 2, ink)
    txt(68, 44, "SleepReport", 14, navy, "B")
    txt(right, 43, category + "    /    DONNÉES SIMULÉES", 9, ink, "B", "right")
    rule(left, 60, right, color=ink, pen=1.2)


def table(rows, step):
    headings = ["Période", "Nuits", "Sommeil", "Éveil", "Endorm.", "Réveil", "Fatigue"]
    with r.c.group("Table"):
        with r.c.row() as cell:
            for x, name in zip([left, 185, 272, 348, 430, 503, right], headings):
                with cell("Endormissement" if name == "Endorm." else None):
                    txt(x, 300, name, 9.3, teal if x == right else muted, "B", "left" if x == left else "right")
        rule(left, 309, right)
        groups = blocks(rows)
        for i, group in enumerate(groups):
            day = group[0].day
            period = f"{day.day}–{group[-1].day.day} juin" if len(rows) <= 30 else month(day)
            n, sleep, awake, fatigue, onset, wake = stats(group)
            y = 309 + i * step
            if n <= 2:
                rect(left, y, 519, step, sand)
            elif i % 2 == 0:
                rect(left, y, 519, step, "#F4F6FA")
            measures = [hour(sleep), f"{awake} min", clock(onset), clock(wake)] if n else ["—"] * 4
            values = [period, f"{n} / {len(group)}", *measures, fatigue]
            positions = [left + 5, 185, 272, 348, 430, 503, right - 3]
            with r.c.row() as cell:
                for x, value, width in zip(positions, values, [90, 52, 75, 60, 67, 65, 49]):
                    ink = teal if x > 503 else rust if n <= 2 else navy
                    with cell("Aucune donnée" if value == "—" else None):
                        txt(x, y + step / 2 + 3.4, value, 9.7, ink, "B" if x == 272 else "V",
                            "left" if x < 100 else "right", width)
    y = 309 + len(groups) * step + 21
    txt(left, y, "Nuits avec mesure / nuits prévues. Fatigue déclarée / réponses. Tiret = aucune donnée.",
        9.3, muted, limit=520)
    if len(rows) >= 181:
        txt(left, y + 19, "Février sans mesure. Avril ne compte que 2 nuits et ne représente pas le mois entier.",
            9.6, rust, "B", limit=520)
    else:
        chart(rows, y)


def chart(rows, y):
    txt(left, y + 22, "Sommeil par nuit mesurée", 12, navy, "B", role="H2")
    scale = 103 if len(rows) == 14 else 75
    base = y + 37 + scale
    step = 518 / len(rows)
    with r.c.figure(r.nightly_values(row.sleep for row in rows)):
        for i, row in enumerate(rows):
            x = left + (i + .5) * step
            if row.sleep is not None:
                height = row.sleep * scale / 540
                rect(x - step * .32, base - height, step * .64, height, indigo, 2)
            else:
                txt(x, base - 3, "—", 9, rust, "B", "center")
            txt(x, base + 14, str(row.day.day), 8.6, muted, "V", "center")
        rule(left, base, right)
    txt(left, base + 32, "Jours de juin   /   Échelle de 0 à 9 h   /   Les tirets signalent les nuits sans mesure.",
        9.3, muted)


def excerpt(rows, caption, summary):
    count = len(rows)
    answers = [row.tired for row in rows if row.tired is not None]
    lines = [
        f"Données simulées, {caption} à Paris. {summary.count} nuits mesurées sur {count}.",
        f"Sommeil moyen hors éveil {hour(summary.sleep)} par nuit. Éveil nocturne cumulé moyen {summary.awake} min.",
        f"Fatigue au réveil signalée {sum(answers)} fois sur {len(answers)} réponses au journal.",
    ]
    if count >= 181:
        lines.append("Aucune nuit mesurée en février, seulement deux en avril. Journal indépendant.")
        if count == 365:
            lines.append("Aucune réponse au journal en septembre 2025.")
    else:
        lines.append(f"Endormissement moyen à {clock(summary.offset)}, réveil final moyen à {clock(summary.wake)}.")
        if count == 14:
            lines.append("De 7 h 10 à 6 h 42 par nuit (−28 min). Six nuits mesurées par semaine.")
        else:
            missing = ", ".join(str(x.day.day) for x in rows if x.sleep is None)
            lines.append(f"Nuits sans mesure les {missing} juin.")
    lines.append("Aucune conclusion diagnostique.")
    return lines


def summary_page(index, count):
    title, caption, step = PERIODS[count]
    rows = window(count)
    summary = stats(rows)
    header(title, "CONSULTATION", indigo)
    txt(left, 96, "Sommeil sur " + title, 25, navy, "B", role="H1")
    txt(left, 119, caption + "    ·    Paris    ·    Nuits classées par date de réveil", 10, muted)
    rect(left, 138, 519, 83, lilac, 9)
    for x, name, value, sub in [
        (51, "SOMMEIL", hour(summary.sleep), "par nuit mesurée"),
        (184, "ÉVEIL", f"{summary.awake} min", "cumulé par nuit"),
        (308, "NUITS", f"{summary.count} / {count}", "avec mesure"),
        (445, "FATIGUE", summary.fatigue, "oui / réponses"),
    ]:
        label(x, 158, name, indigo if x < 440 else teal)
        txt(x, 186, value, 17, navy, "B", limit=115)
        txt(x, 207, sub, 9, muted)
    txt(left, 247, "Horaires moyens", 11, navy, "B", role="H2")
    txt(164, 247, f"Endormissement à {clock(summary.offset)}     /     Réveil final à {clock(summary.wake)}", 11)
    txt(left, 267, "Horaires et durées arrondis séparément à la minute. Fatigue au réveil déclarée.", 10, muted)
    table(rows, step)
    rect(left, 650, 519, 105, mint, 8)
    label(51, 666, "EXTRAIT POUR LE DOSSIER   /   SIMULATION", teal)
    lines = excerpt(rows, caption, summary)
    with r.c.paragraph(lines):
        for i, line in enumerate(lines):
            txt(51, 682 + 13 * i, line, 10, navy, limit=493)
    rule(left, 770, right)
    txt(left, 788, "Source fictive. Une nuit mesurée inclut sommeil, éveil et horaires. Poids égal par nuit.",
        9.3, muted, limit=520)
    txt(left, 805, "Les absences sont exclues par source. Aucune conclusion diagnostique.", 9.3, muted)
    txt(right, 805, f"{index} / 4", 9, indigo, "B", "right")
    r.c.showPage()
    return "\n".join(lines)


def agenda_row(y, values, heading=False):
    with r.c.row() as cell:
        for x, value, width in zip([43, 223, 295, 383, 460, 550], values, [80, 100, 66, 73, 71, 81]):
            ink = muted if heading else teal if x == 550 else navy
            with cell("Aucune donnée" if value == "—" else None):
                txt(x, y, value, 9.3 if heading else 9.8, ink, "B" if heading or x == 383 else "V",
                    "left" if x == 43 else "right", width)


def agenda_page(index, rows):
    name = month(rows[0].day)
    header(name, "AGENDA", teal)
    # PDFKit can join the year and night count across these two tags.
    txt(left, 96, name + " ", 23, navy, "B", role="H1")
    count = stats(rows).count
    coverage = f"{count} nuits sur {len(rows)} avec mesure" if count else f"Aucune nuit mesurée sur {len(rows)}"
    txt(right, 95, coverage, 11, teal, "B", "right")
    txt(left, 119, "Heures de Paris. Chaque ligne correspond au matin du réveil final.", 10, muted)
    with r.c.group("Table"):
        agenda_row(147, ["Date", "Endormissement", "Réveil", "Sommeil", "Éveil", "Fatigue"], True)
        rule(left, 154, right)
        for i, x in enumerate(rows):
            y = 155 + 18 * i
            if i % 2 == 0:
                rect(left, y, 519, 18, "#F1F4F9")
            measures = ["—"] * 4 if x.sleep is None else [
                clock(x.offset), clock(x.wake), hour(x.sleep), f"{x.awake} min"
            ]
            agenda_row(y + 12.4, [x.day.isoformat(), *measures, ANSWERS[x.tired] or "—"])
    rule(left, 722, right)
    txt(left, 742, "Sommeil hors éveil. Éveil cumulé entre endormissement et réveil final.", 9.8)
    txt(left, 759, "Fatigue au réveil déclarée dans le journal. Tiret = mesure ou réponse absente.", 9.8)
    txt(left, 776, "Les durées tiennent compte des changements d’heure. Horaires locaux affichés.", 9.8)
    txt(left, 807, "Scénario fictif. Aucune conclusion diagnostique.", 9.5, muted)
    txt(right, 807, f"{index} / 12", 9.5, teal, "B", "right")
    r.c.showPage()


ANSWERS = {True: "Oui", False: "Non", None: ""}


def write_csv(path):
    with path.open("w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file, delimiter=";", lineterminator="\n")
        writer.writerow(["Source", "Date du réveil (Paris)", "Endormissement (Paris)",
                         "Réveil final (Paris)", "Sommeil (min)", "Éveil cumulé (min)", "Fatigue au réveil"])
        for x in DAYS:
            begin = end = ""
            if x.sleep is not None:
                begin = x.onset.isoformat(timespec="minutes")
                end = x.end.isoformat(timespec="minutes")
            writer.writerow(["Simulation", x.day.isoformat(), begin, end, x.sleep, x.awake, ANSWERS[x.tired]])


def export(out):
    out = out.resolve()
    out.mkdir(exist_ok=True)
    write_csv(out / "Nuits-simulees.csv")
    r.start(out / "Agenda-365.pdf")
    r.c.setTitle("SleepReport • 365 matins simulés")
    r.c.setAuthor("SleepReport")
    for index, rows in enumerate(blocks(DAYS), 1):
        agenda_page(index, rows)
    r.c.save()

    r.start(out / "Rapports-4-periodes.pdf")
    r.c.setTitle("SleepReport • Quatre périodes • Données simulées")
    r.c.setAuthor("SleepReport")
    excerpts = [summary_page(index, count) for index, count in enumerate(PERIODS, 1)]
    r.c.save()
    (out / "Extraits.txt").write_text("\n\n".join(excerpts) + "\n", encoding="utf-8")


if __name__ == "__main__":
    export(Path(__file__).resolve().parent / "periodes")
