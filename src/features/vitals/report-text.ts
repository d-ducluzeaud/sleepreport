import { consultationPeriod } from "../../domain/consultation/index.ts";
import { days, disclaimer, type Consultation, type Metric } from "./model/consultation.ts";

export function readingLabel(id: Metric, title: string) {
  return id === "wristDeltaC" ? title + " (écart)" : title;
}

export const readingPeriod = "Constantes du 7 au 13 décembre 2026 uniquement";
export const readingNote =
  "Une valeur fictive par nuit renseignée, sans horaire de mesure ni méthode d’agrégation définis.";

export function doctorSummary({ period, complete, total, sleep, awake }: Consultation) {
  const dates = consultationPeriod(period).dates.toLowerCase();
  const excluded = total - complete;
  const coverage =
    excluded === 0
      ? `Les ${total} nuits sont complètes.`
      : `${complete} ${complete === 1 ? "nuit complète" : "nuits complètes"} sur ${total}. ${excluded} ${excluded === 1 ? "nuit exclue" : "nuits exclues"} faute de données suffisantes.`;
  return `Données simulées. Réveils ${dates}, heure de Paris. ${coverage} Par nuit complète, on compte en moyenne ${sleep.replaceAll(" ", "\u00a0")} de sommeil et ${awake.replaceAll(" ", "\u00a0")} d’éveil cumulé pendant l’enregistrement. Ce relevé ne permet pas de poser un diagnostic.`;
}

export const averagesTitle = "Moyennes par nuit complète";

export function reportText(report: Consultation) {
  const { nights, months, series } = report;
  const lines = [
    "SleepReport · Rapport médecin",
    doctorSummary(report),
    "",
    consultationPeriod(report.period).dates + " · Réveils en heure de Paris",
  ];
  if (nights.length > 0) {
    lines.push(
      "Sommeil · Endormissement → réveil · Durée de sommeil · Éveil cumulé",
      ...nights.map((n) => [n.onset + " → " + n.wake, n.sleep, n.awake].join(" · ")),
    );
  } else {
    lines.push(
      averagesTitle,
      "Réveils · Nuits complètes · Sommeil · Éveil cumulé",
      ...months.map((m) => [m.label, m.complete + "/" + m.total, m.sleep, m.awake].join(" · ")),
    );
  }
  if (series.length > 0) lines.push("", readingPeriod, readingNote);
  for (const { title, unit, short, count, values } of series) {
    lines.push("", title + " · " + unit, `${count} nuits sur ${days.length} avec mesure`);
    days.forEach((day, i) => {
      const reading = values[i];
      lines.push(
        "2026-12-" +
          String(day).padStart(2, "0") +
          "   " +
          (reading === "—" ? "Non mesuré" : `${reading} ${short}`),
      );
    });
  }
  lines.push("", disclaimer);
  return lines.join("\n");
}
