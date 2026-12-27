import { StyleSheet, Text, View } from "react-native";

const metrics = {
  heartBpm: {
    title: "Fréquence cardiaque",
    unit: "Battements par minute",
    short: "bpm",
    color: "#ffb2a1",
  },
  breathsPerMinute: {
    title: "Fréquence respiratoire",
    unit: "Respirations par minute",
    short: "resp./min",
    color: "#94dffe",
  },
} as const;

// Dates of waking in the simulated week of December 2026.
const days = [7, 8, 9, 10, 11, 12, 13] as const;
type Props = {
  stacked?: boolean;
  metric: keyof typeof metrics;
  readings: Readonly<Record<(typeof days)[number], number | null>>;
};

function present(value: number | null, unit: string) {
  if (value === null) return { text: "—", invalid: false, spoken: "aucune mesure", value: null };
  if (!Number.isFinite(value) || value < 0) {
    return { text: "N/D", invalid: true, spoken: "mesure invalide", value: null };
  }
  const text = String(value).replace(".", ",");
  return { text, invalid: false, spoken: `${text} ${unit.toLowerCase()}`, value };
}

export function RateChart({ metric, readings, stacked = false }: Props) {
  const { title, unit, short, color } = metrics[metric];
  const points = days.map((day) => ({ day, ...present(readings[day], unit) }));
  const maximum = Math.max(...points.map(({ value }) => value ?? 0));
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.caption}>{unit}</Text>
      <View style={stacked ? styles.rows : styles.series}>
        {points.map(({ day, value, text, spoken, invalid }) => {
          const extent = value !== null && value > 0 ? (value / maximum) * 100 : 0;
          const rowText =
            value !== null ? `${text} ${short}` : invalid ? "Mesure invalide" : "Aucune mesure";
          return (
            <View
              key={day}
              accessible
              accessibilityLabel={`Nuit du ${day - 1} au ${day} décembre, ${title.toLowerCase()}, ${spoken}`}
              style={stacked ? styles.row : styles.column}
            >
              {stacked && (
                <Text selectable style={styles.caption}>
                  {day} déc.
                </Text>
              )}
              <Text selectable style={styles.value}>
                {stacked ? rowText : text}
              </Text>
              <View style={stacked ? styles.horizontalTrack : styles.track}>
                {extent > 0 && (
                  <View
                    style={[
                      { backgroundColor: color, borderRadius: 8 },
                      stacked ? { width: `${extent}%`, height: "100%" } : { height: `${extent}%` },
                    ]}
                  />
                )}
              </View>
              {!stacked && (
                <Text selectable style={styles.caption}>
                  {day}
                </Text>
              )}
            </View>
          );
        })}
      </View>
      {!stacked && points.some(({ invalid }) => invalid) && (
        <Text style={styles.caption}>N/D indique une mesure invalide.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    padding: 16,
    borderRadius: 22,
    borderCurve: "continuous",
    backgroundColor: "#18223c",
    gap: 4,
  },
  title: { color: "#f7f8ff", fontSize: 19, fontWeight: "700", letterSpacing: -0.4 },
  caption: { color: "#c3cae0", fontSize: 14, fontVariant: ["tabular-nums"] },
  rows: { gap: 20, marginTop: 16 },
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  horizontalTrack: { width: "100%", height: 8, borderRadius: 4, backgroundColor: "#ffffff12" },
  series: { flexDirection: "row", marginTop: 12 },
  column: { flex: 1, alignItems: "center", gap: 8 },
  value: { color: "#f7f8ff", fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  track: {
    height: 72,
    width: 16,
    borderRadius: 8,
    justifyContent: "flex-end",
    backgroundColor: "#ffffff12",
  },
});
