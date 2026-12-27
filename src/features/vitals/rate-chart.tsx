import { StyleSheet, Text, View } from "react-native";

import { days, metrics, present, type Metric, type Readings } from "./model/consultation";

type Props = {
  stacked?: boolean;
  metric: Metric;
  readings: Readings;
};

export function RateChart({ metric, readings, stacked = false }: Props) {
  const { title, unit, short, color } = metrics[metric];
  const points = days.map((day) => ({ day, ...present(readings[day], metric) }));
  const maximum =
    metric === "spo2Percent" ? 100 : Math.max(...points.map(({ value }) => Math.abs(value ?? 0)));
  // Signed bars share a centered zero and the same scale on either side.
  const signed = metric === "wristDeltaC";
  const span = signed ? 50 : 100;
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.caption}>{unit}</Text>
      <View style={stacked ? styles.rows : styles.series}>
        {points.map(({ day, value, text, spoken, invalid }) => {
          const extent = maximum > 0 && value !== null ? (value / maximum) * span : 0;
          const start = 100 - span + Math.min(0, extent);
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
                {extent !== 0 && (
                  <View
                    style={[
                      { position: "absolute", backgroundColor: color, borderRadius: 8 },
                      stacked
                        ? { left: `${start}%`, width: `${Math.abs(extent)}%`, height: "100%" }
                        : { bottom: `${start}%`, height: `${Math.abs(extent)}%`, width: "100%" },
                    ]}
                  />
                )}
                {signed && (
                  <View
                    style={[
                      styles.zero,
                      stacked
                        ? { left: "50%", width: 1, height: "100%" }
                        : { bottom: "50%", height: 1, width: "100%" },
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
  zero: { position: "absolute", backgroundColor: "#c3cae0" },
  horizontalTrack: { width: "100%", height: 8, borderRadius: 4, backgroundColor: "#ffffff12" },
  series: { flexDirection: "row", marginTop: 12 },
  column: { flex: 1, alignItems: "center", gap: 8 },
  value: { color: "#f7f8ff", fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] },
  track: {
    height: 72,
    width: 16,
    borderRadius: 8,
    backgroundColor: "#ffffff12",
  },
});
