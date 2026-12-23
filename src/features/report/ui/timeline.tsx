import { useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { Night } from "./night";
import { phases } from "./phases";

// React Native Web forwards a DOM click. Keyboard clicks have zero detail
// and may carry zero offsets even though the user did not target a bar.
function plotPoint(
  event?:
    | { locationX: number; locationY: number }
    | { detail: number; offsetX: number; offsetY: number },
) {
  if (event && "offsetX" in event) {
    return event.detail > 0 ? { locationX: event.offsetX, locationY: event.offsetY } : undefined;
  }
  return event;
}

// Only snap to a nearby bar in the tapped lane. Elsewhere, including gaps,
// the horizontal position still addresses the full elapsed timeline.
function periodAt(periods: Night["periods"], width: number, x: number, lane: number) {
  if (x <= 0) return 0;
  if (x >= width) return periods.length - 1;
  const span = periods.reduce((sum, period) => sum + period.weight, 0);
  let elapsed = 0;
  let atTime = periods.length - 1;
  let nearest: number | undefined;
  let distance = 8;
  for (const [index, { phase, weight }] of periods.entries()) {
    const start = (elapsed / span) * width;
    elapsed += weight;
    const end = (elapsed / span) * width;
    const inside = x >= start && x < end;
    if (inside) atTime = index;
    if (phase === "missing" || phase === "unknown") {
      if (inside) return index;
      continue;
    }
    if (phases[phase].lane !== lane) continue;
    const offset = Math.max(start - x, x - end, 0);
    if (offset <= distance) {
      nearest = index;
      distance = offset;
    }
  }
  return nearest ?? atTime;
}

export function Timeline({
  report,
  selected,
  choose,
  activate,
  compact,
}: {
  report: Night;
  selected?: number;
  choose: (index: number) => void;
  activate: () => void;
  compact: boolean;
}) {
  const detailed = selected !== undefined;
  const labels = detailed && !compact;
  const midnight = report.midnightPosition ?? null;
  const [axisWidth, setAxisWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  // Reserve one and a half time labels at the ends and one between tick centres.
  const labelWidth = 40 * fontScale;
  const ticks = compact
    ? []
    : report.ticks.filter(
        ({ position }, index, marks) =>
          Math.min(position, 1 - position) * axisWidth >= 1.5 * labelWidth &&
          (position - (marks[index - 1]?.position ?? 0)) * axisWidth >= labelWidth,
      );
  const pitch = detailed ? 34 : 19;
  const height = detailed ? 17 : 12;
  const firstTop = detailed ? 21 : 2;
  const top = (phase: keyof typeof phases) => firstTop + phases[phase].lane * pitch;

  // The text list and step buttons provide the same selections at full touch size.
  return (
    <View style={{ paddingLeft: labels ? 80 : 0, paddingRight: labels ? 16 : 0 }}>
      {midnight !== null && (
        <Text
          accessible={false}
          style={[
            styles.tick,
            {
              // Anchor the same fraction of the label and the plot. Even next to
              // an endpoint the full label stays inside its own row.
              alignSelf: "flex-start",
              left: `${midnight * 100}%`,
              transform: [{ translateX: `${-midnight * 100}%` }],
              marginBottom: 6,
              color: "#f7f8ff",
              fontWeight: "600",
            },
          ]}
        >
          Minuit
        </Text>
      )}
      <View
        style={{
          height: detailed ? 151 : 71,
          flexDirection: "row",
          borderColor: "#95a1cf30",
          borderLeftWidth: 1,
          borderRightWidth: 1,
        }}
      >
        {Object.values(phases).map(({ lane, short }) => (
          <View
            key={short}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: firstTop + lane * pitch,
              height,
              backgroundColor: detailed ? "#49659a30" : "#49659a1d",
              justifyContent: "center",
            }}
          >
            {labels && (
              <Text accessible={false} style={[styles.tick, { position: "absolute", left: -80 }]}>
                {short}
              </Text>
            )}
          </View>
        ))}
        {ticks.map(({ position }) => (
          <View
            key={position}
            style={{
              position: "absolute",
              left: `${position * 100}%`,
              height: "100%",
              width: 1,
              backgroundColor: "#95a1cf30",
            }}
          />
        ))}
        {report.periods.map(({ startMs, phase, weight }, index) => {
          if (phase === "missing" || phase === "unknown") {
            return (
              <View
                key={startMs}
                testID={`segment-${index}`}
                style={{
                  flex: weight,
                  backgroundColor: phase === "missing" ? "#0a1021" : "#c4cce133",
                }}
              >
                {selected === index && (
                  <View testID="gap-outline" pointerEvents="none" style={styles.outline} />
                )}
              </View>
            );
          }
          const y = top(phase);
          const previous = report.periods[index - 1];
          const color = phases[phase].color;
          return (
            <View key={startMs} testID={`segment-${index}`} style={{ flex: weight }}>
              {previous && previous.phase !== "unknown" && previous.phase !== "missing" && (
                <View
                  style={{
                    position: "absolute",
                    top: Math.min(y, top(previous.phase)) + height / 2,
                    height: Math.abs(y - top(previous.phase)),
                    width: 1.5,
                    opacity: 0.46,
                    backgroundColor: color,
                  }}
                />
              )}
              <View style={{ top: y, height, borderRadius: 4, backgroundColor: color }}>
                {selected === index && <View style={styles.outline} />}
              </View>
            </View>
          );
        })}
        {midnight !== null && (
          <View
            testID="midnight-marker"
            pointerEvents="none"
            style={{
              position: "absolute",
              left: `${midnight * 100}%`,
              top: 0,
              bottom: 0,
              width: 1,
              marginLeft: -0.5,
              alignItems: "center",
              backgroundColor: "#f7f8ff",
            }}
          >
            <View
              style={{ top: -3, width: 6, height: 6, borderRadius: 3, backgroundColor: "#f7f8ff" }}
            />
          </View>
        )}
        <Pressable
          testID="timeline-plot"
          accessibilityRole="button"
          accessibilityLabel={
            detailed
              ? "Afficher la période sélectionnée"
              : `Explorer la chronologie de ${report.start} à ${report.end}`
          }
          onLayout={({ nativeEvent }) => setAxisWidth(nativeEvent.layout.width)}
          onAccessibilityTap={activate}
          onPress={(event) => {
            const touch = plotPoint(event?.nativeEvent);
            if (
              !axisWidth ||
              !touch ||
              !Number.isFinite(touch.locationX) ||
              !Number.isFinite(touch.locationY)
            ) {
              activate();
              return;
            }
            const lane = Math.round((touch.locationY - firstTop - height / 2) / pitch);
            choose(periodAt(report.periods, axisWidth, touch.locationX, lane));
          }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginTop: 5,
          flexWrap: "wrap",
        }}
      >
        <Text accessible={false} style={styles.tick}>
          {report.start}
        </Text>
        {ticks.map(({ label, position }) => (
          <View
            key={position}
            style={{
              position: "absolute",
              left: `${position * 100}%`,
              alignItems: "center",
              width: 0,
            }}
          >
            <Text
              accessible={false}
              style={[styles.tick, { width: labelWidth, textAlign: "center" }]}
            >
              {label}
            </Text>
          </View>
        ))}
        <Text accessible={false} style={styles.tick}>
          {report.end}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tick: { fontSize: 12, color: "#bac3dc", fontVariant: ["tabular-nums"] },
  outline: {
    position: "absolute",
    inset: -3,
    borderWidth: 2,
    borderColor: "white",
    borderRadius: 7,
  },
});
