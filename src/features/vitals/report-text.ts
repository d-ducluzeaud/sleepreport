import { disclaimer, period, type Consultation, type Metric } from "./model/consultation";

export function readingLabel(id: Metric, title: string) {
  return id === "wristDeltaC" ? title + " (écart)" : title;
}

export const readingNote =
  "Une valeur fictive par nuit renseignée, sans horaire de mesure ni méthode d’agrégation définis.";

export function reportText({ nights, series }: Consultation) {
  const lines = [
    "SleepReport · Rapport médecin",
    disclaimer,
    period + " · Réveils en heure de Paris",
    "",
    "Sommeil · Endormissement → réveil · Durée de sommeil · Éveil cumulé",
    ...nights.map((n) => [n.onset + " → " + n.wake, n.sleep, n.awake].join(" · ")),
  ];
  if (series.length > 0) lines.push("", readingNote);
  for (const { title, unit, short, count, values } of series) {
    lines.push("", title + " · " + unit, `${count} nuits sur ${nights.length} avec mesure`);
    nights.forEach(({ date }, i) => {
      const reading = values[i];
      lines.push(date + "   " + (reading === "—" ? "Non mesuré" : `${reading} ${short}`));
    });
  }
  return lines.join("\n");
}
