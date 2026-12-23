import { Pressable, StyleSheet, Text, View } from "react-native";
import type { HistoryData } from "../history-data";
import { monthInsights } from "../model/history";
import { duration } from "./night";
import { roundedTrendMinutes } from "./trend-chart";

const months = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const dates = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const semesters = ["De janvier à juin", "De juillet à décembre"] as const;

function monthName(month: string) {
  return months.format(Date.parse(month + "-01"));
}

function average(minutes: number) {
  return duration(roundedTrendMinutes(minutes) * 60_000).text.replaceAll(" ", "\u00a0");
}

function coverage(month: string, mean: number, count: number, days: number) {
  const name = monthName(month);
  const label = count === 1 ? "nuit complète" : "nuits complètes";
  return `${name.charAt(0).toUpperCase() + name.slice(1)} · ${average(mean)} · ${count} ${label} sur\u00a0${days}`;
}

function difference(delta: number, previous?: string) {
  if (delta === 0)
    return previous ? `Même moyenne qu’en ${previous}` : "Même moyenne en semaine et le week-end";
  if (Math.abs(delta) < 1)
    return previous
      ? `Moins d’une minute d’écart avec ${previous}`
      : "Moins d’une minute d’écart entre semaine et week-end";
  const amount = `${average(Math.abs(delta))} de ${delta > 0 ? "plus" : "moins"}`;
  return previous ? `${amount} en moyenne qu’en ${previous}` : `${amount} le week-end`;
}

function counts({ weekendCount, weekdayCount }: { weekendCount: number; weekdayCount: number }) {
  return `${weekendCount} ${weekendCount === 1 ? "nuit" : "nuits"} le week-end et ${weekdayCount} en semaine`;
}

type Props = {
  year: HistoryData;
  monthIndex: number;
  onSelectDate: (date: string) => void;
};

export function MonthInsights({ year, monthIndex, onSelectDate }: Props) {
  const insights = monthInsights(year, monthIndex);
  if (!insights) return null;
  const { month, previous, weekend, context, half, extremes } = insights;
  return (
    <View style={styles.panel}>
      <View style={styles.group}>
        <Text accessibilityRole="header" style={styles.label}>
          Repères du mois
        </Text>
        <Text style={styles.caption}>
          {previous || weekend || extremes
            ? "Sommeil moyen par nuit · Écarts calculés avant arrondi"
            : "Sommeil moyen par nuit"}
        </Text>
        {previous && (
          <Text style={styles.title}>{difference(previous.delta, monthName(previous.month))}</Text>
        )}
        <Text style={styles.body}>
          {coverage(month.month, month.mean, month.count, month.days.length)}
        </Text>
        {previous && (
          <Text style={styles.body}>
            {coverage(previous.month, previous.mean, previous.count, previous.days)}
          </Text>
        )}
      </View>
      {weekend && (
        <View style={[styles.group, styles.separator]}>
          <Text accessibilityRole="header" style={styles.label}>
            Semaine et week-end
          </Text>
          <Text style={styles.title}>{difference(weekend.delta)}</Text>
          <Text style={styles.body}>
            {`${average(weekend.weekendMean)} de sommeil en moyenne pour les nuits qui se terminent le samedi ou le dimanche, contre ${average(weekend.weekdayMean)} en semaine.`}
          </Text>
          <Text style={styles.caption}>{counts(weekend)}</Text>
          {context && (
            <Text style={styles.body}>
              {`${semesters[half]}, ${difference(context.delta).toLowerCase()} (${counts(context)}).`}
            </Text>
          )}
        </View>
      )}
      {extremes && (
        <View style={[styles.group, styles.separator]}>
          <Text accessibilityRole="header" style={styles.label}>
            Deux nuits à explorer
          </Text>
          <Text style={styles.title}>
            {extremes.delta < 1
              ? "Moins d’une minute d’écart"
              : `${average(extremes.delta)} d’écart`}
          </Text>
          <Text style={styles.body}>
            Compare les heures de réveil disponibles et les moments d’éveil.
          </Text>
          <NightButton label="La plus courte" {...extremes.shortest} onSelectDate={onSelectDate} />
          <NightButton label="La plus longue" {...extremes.longest} onSelectDate={onSelectDate} />
        </View>
      )}
    </View>
  );
}

function NightButton({
  date,
  minutes,
  label,
  onSelectDate,
}: {
  date: string;
  minutes: number;
  label: string;
  onSelectDate: Props["onSelectDate"];
}) {
  const name = dates.format(Date.parse(date)).replace(/^1 /, "1er ");
  const time = duration(Math.round(minutes * 60_000));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Sélectionner la nuit ${label.toLowerCase()}, ${name}, ${time.spoken}`}
      onPress={() => onSelectDate(date)}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Text style={styles.body}>{label}</Text>
      <Text style={styles.link}>{`${name} · ${time.text} →`}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    marginTop: 20,
    padding: 17,
    backgroundColor: "#18223c",
    borderRadius: 22,
    borderCurve: "continuous",
    gap: 16,
  },
  group: { gap: 8 },
  separator: { borderTopWidth: 1, borderTopColor: "#ffffff20", paddingTop: 16 },
  label: { color: "#ffd48d", fontWeight: "600", fontSize: 16 },
  title: { color: "#f7f8ff", fontWeight: "600", fontSize: 21, letterSpacing: -0.5 },
  body: { color: "#edf1ff", fontSize: 16, fontVariant: ["tabular-nums"] },
  caption: { color: "#cbd4ed", fontSize: 14 },
  action: { gap: 4, paddingVertical: 6, minHeight: 44 },
  pressed: { opacity: 0.65 },
  link: { fontSize: 17, fontWeight: "600", color: "#c9d6ff", fontVariant: ["tabular-nums"] },
});
