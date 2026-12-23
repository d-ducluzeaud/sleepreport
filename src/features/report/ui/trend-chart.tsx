import { duration as nightDuration } from "./night";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

type ChartMode = {
  list: boolean;
  onListChange: (list: boolean) => void;
};

type Day = {
  date: string;
  status: "complete" | "incomplete" | "empty" | "absent" | "conflict";
  minutes?: number;
};

type Month = {
  month: string;
  count: number;
  min?: number;
  mean?: number;
  max?: number;
};

type Dates = {
  days: readonly Day[];
  selectedDate: string;
  selectedContent?: (row?: React.ReactElement) => React.ReactNode;
  onSelectDate: (date: string) => void;
};

type Months = {
  months: readonly Month[];
  onSelectMonth: (month: string) => void;
};

const ink = "#f7f8ff";
const muted = "#bac3dc";
const blue = "#a9c7ff";
const gold = "#ffd48d";
const night = "#0a1021";
const grid = "#344566";
const hidden = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const monthFormat = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });

// Keep positive durations below one minute distinct from zero sleep.
export function roundedTrendMinutes(minutes: number) {
  return minutes < 1 ? minutes : Math.round(minutes);
}

function rangeValue(minutes: number) {
  return { minutes, ...nightDuration(roundedTrendMinutes(minutes) * 60_000) };
}

// Four equally spaced whole-hour ticks, including the lowest and highest samples.
function scale(values: number[]) {
  const start = Math.floor(Math.min(...values) / 60);
  const step = Math.max(1, Math.ceil((Math.max(...values) / 60 - start) / 3));
  const span = 3 * step * 60;
  return {
    ticks: [0, 1, 2, 3].map((i) => `${start + i * step} h`),
    fraction: (minutes: number) => (minutes - start * 60) / span,
  };
}
type Axis = ReturnType<typeof scale>;

function Heading({
  title,
  available,
  list,
  onListChange,
}: ChartMode & { title: string; available: boolean }) {
  return (
    <View style={[styles.row, { flexWrap: "wrap", justifyContent: "space-between" }]}>
      <Text accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
      {available && (
        <Pressable
          accessibilityRole="button"
          onPress={() => onListChange(!list)}
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
        >
          <Text style={styles.action}>{list ? "Graphique" : "Liste"}</Text>
        </Pressable>
      )}
    </View>
  );
}

function reading(day: Day) {
  return day.status === "complete" ? day.minutes : undefined;
}

const states = {
  complete: "Durée indisponible",
  incomplete: "Nuit incomplète",
  absent: "Sans données",
  empty: "Sans données",
  conflict: "Données incohérentes",
};

export function MonthChart(props: Dates & ChartMode) {
  const { days, selectedDate, onSelectDate, list, selectedContent } = props;
  const values = days.map(reading).filter((value) => value !== undefined);
  const available = values.length > 0;
  return (
    <>
      <View style={{ gap: 8 }}>
        <Heading {...props} title="Sommeil par nuit" available={available} />
        {available && !list ? (
          <MonthPlot {...props} axis={scale(values)} />
        ) : (
          <View>
            {days.map((day) => {
              const selected = day.date === selectedDate;
              const label = dayFormat.format(new Date(day.date)).replace(/^1 /, "1er ");
              const value = reading(day);
              const time = value === undefined ? null : nightDuration(value * 60_000);
              const state = states[day.status];
              const button = (
                <Pressable
                  key={day.date}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label}, ${time?.spoken ?? state}`}
                  onPress={() => onSelectDate(day.date)}
                  style={({ pressed }) => [
                    styles.item,
                    styles.day,
                    selected && styles.selected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.body, selected && { color: gold }]}>{label}</Text>
                  <Text style={styles.value}>{time?.text ?? state}</Text>
                </Pressable>
              );
              return selected && selectedContent ? (
                <Fragment key={day.date}>{selectedContent(button)}</Fragment>
              ) : (
                button
              );
            })}
          </View>
        )}
      </View>
      {available && !list && selectedContent?.()}
    </>
  );
}

// Prioritize the selection and gaps when space is too tight for every date.
function tickIndices(days: readonly Day[], selected: number, spacing: number) {
  const gaps = days.flatMap((day, i) => (reading(day) === undefined ? [i] : []));
  const labels: number[] = [];
  const interval = Math.max(Math.ceil(spacing), Math.ceil(days.length / 8));
  const regular = days.flatMap((_, i) => ((i + 1) % interval === 0 ? [i] : []));
  for (const i of [selected, 0, days.length - 1, ...gaps, ...regular]) {
    if (days[i] && labels.every((j) => Math.abs(i - j) >= spacing)) labels.push(i);
  }
  return labels;
}

function MonthPlot({ days, selectedDate, onSelectDate, axis }: Dates & { axis: Axis }) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const height = Math.max(124, 66 * fontScale);
  const step = width / Math.max(1, days.length - 1);
  const selected = days.findIndex((day) => day.date === selectedDate);
  const ticks = tickIndices(days, selected, (28 * fontScale) / step);
  const level = (value: number) => height * axis.fraction(value);
  return (
    <View {...hidden} style={{ paddingTop: 16 * fontScale }}>
      <Pressable
        testID="month-plot"
        accessible={false}
        focusable={false}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onPress={({ nativeEvent }) => {
          // React Native Web forwards DOM clicks, including non-pointer activations.
          if ("detail" in nativeEvent && nativeEvent.detail === 0) return;
          const x = "offsetX" in nativeEvent ? nativeEvent.offsetX : nativeEvent.locationX;
          if (step <= 0 || typeof x !== "number" || !Number.isFinite(x)) return;
          const day = days[Math.round(x / step)];
          if (day) onSelectDate(day.date);
        }}
        style={{
          height: height + 24 + 24 * fontScale,
          marginLeft: 9 * fontScale,
          marginRight: 45 * fontScale,
        }}
      >
        <View pointerEvents="none" style={{ height }}>
          {axis.ticks.map((label, i) => (
            <View
              key={label}
              style={{
                position: "absolute",
                width: "100%",
                bottom: (i * height) / 3,
                justifyContent: "center",
              }}
            >
              <View style={{ height: 1, backgroundColor: grid }} />
              <Text
                style={[
                  styles.caption,
                  { position: "absolute", left: "100%", marginLeft: 12, width: 40 * fontScale },
                ]}
              >
                {label}
              </Text>
            </View>
          ))}
          {selected >= 0 && (
            <View
              testID="selected-day"
              style={{
                position: "absolute",
                top: -8,
                bottom: 0,
                width: 1,
                left: selected * step,
                backgroundColor: gold,
              }}
            />
          )}
          {days.map((day, i) => {
            const value = reading(day);
            const previous = days[i - 1];
            const before = previous && reading(previous);
            if (value === undefined || before === undefined) return null;
            const rise = level(value) - level(before);
            const length = Math.hypot(step, rise);
            return (
              <View
                key={day.date}
                testID={`line-${day.date}`}
                style={{
                  position: "absolute",
                  height: 2,
                  width: length,
                  backgroundColor: blue,
                  left: (i - 0.5) * step - length / 2,
                  bottom: level(value) - rise / 2 - 1,
                  transform: [{ rotate: `${-Math.atan2(rise, step)}rad` }],
                }}
              />
            );
          })}
          {days.map((day, i) => {
            const value = reading(day);
            const chosen = i === selected;
            return (
              <View
                key={day.date}
                style={{
                  position: "absolute",
                  left: i * step,
                  bottom: 0,
                  alignItems: "center",
                  width: 0,
                }}
              >
                {value !== undefined ? (
                  <View
                    testID={`point-${day.date}`}
                    style={[
                      styles.dot,
                      chosen && styles.mean,
                      {
                        position: "absolute",
                        bottom: level(value),
                        transform: [{ translateY: "50%" }],
                      },
                    ]}
                  />
                ) : (
                  <View
                    style={{
                      position: "absolute",
                      top: 8,
                      height: 8,
                      width: 8,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Gap status={day.status} />
                  </View>
                )}
                {ticks.includes(i) && (
                  <Text
                    style={[
                      styles.caption,
                      { position: "absolute", top: 22, textAlign: "center", width: 26 * fontScale },
                      chosen && { color: gold },
                    ]}
                  >
                    {i + 1}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      </Pressable>
      <View style={styles.legend}>
        <View style={styles.row}>
          <View style={styles.dot} />
          <Text style={styles.caption}>Complète</Text>
        </View>
        <View style={styles.row}>
          <Gap status="incomplete" />
          <Text style={styles.caption}>Incomplète</Text>
        </View>
        <View style={styles.row}>
          <Gap status="absent" />
          <Text style={styles.caption}>Sans données</Text>
        </View>
        {days.some((day) => day.status === "conflict") && (
          <View style={styles.row}>
            <Gap status="conflict" />
            <Text style={styles.caption}>Données incohérentes</Text>
          </View>
        )}
      </View>
    </View>
  );
}

function Gap({ status }: { status: Day["status"] }) {
  if (status === "incomplete") return <View style={styles.ring} />;
  if (status === "conflict") return <View style={styles.diamond} />;
  return <View style={styles.dash} />;
}

function describeMonth({ month, count, min, mean, max }: Month) {
  const date = new Date(`${month}-01T00:00:00Z`);
  const name = monthFormat.format(date);
  const title = name.charAt(0).toUpperCase() + name.slice(1);
  const year = date.getUTCFullYear();
  const total = new Date(Date.UTC(year, date.getUTCMonth() + 1, 0)).getUTCDate();
  const range =
    count > 0 && min !== undefined && mean !== undefined && max !== undefined
      ? { min: rangeValue(min), mean: rangeValue(mean), max: rangeValue(max) }
      : null;
  const empty = count > 0 ? "Durées indisponibles" : "Aucune nuit complète";
  const nights = count <= 1 ? "nuit complète" : "nuits complètes";
  const description = range
    ? `minimum ${range.min.spoken}, moyenne ${range.mean.spoken}, maximum ${range.max.spoken}`
    : empty;
  return {
    month,
    title,
    range,
    empty,
    count: `${count} sur ${total}`,
    label:
      count > 0
        ? `${title} ${year}, ${count} ${nights} sur ${total}, ${description}`
        : `${title} ${year}, ${empty}`,
  };
}

export function SemesterChart(props: Months & ChartMode) {
  const { months, onSelectMonth, list } = props;
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(350);
  const compact = width / fontScale < 330;
  const rows = months.map(describeMonth);
  const limits = rows.flatMap(({ range }) => (range ? [range.min.minutes, range.max.minutes] : []));
  const axis = !list && limits.length ? scale(limits) : null;
  const titleWidth = 94 * fontScale;
  const meanWidth = 76 * fontScale;
  const padding = compact ? 20 * fontScale : 4;
  return (
    <View testID="semester" onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <Heading {...props} title="Mois par mois" available={limits.length > 0} />
      {axis && (
        <View {...hidden}>
          <View style={styles.legend}>
            <View style={styles.row}>
              <View style={[styles.range, { width: 24 }]} />
              <Text style={styles.caption}>Du minimum au maximum</Text>
            </View>
            <View style={styles.row}>
              <View style={styles.mean} />
              <Text style={styles.caption}>Moyenne</Text>
            </View>
          </View>
          <View
            style={{
              marginLeft: compact ? padding : titleWidth + padding,
              marginRight: compact ? padding : meanWidth + padding,
              height: 24 * fontScale,
            }}
          >
            {axis.ticks.map(
              (label, i) =>
                (width / fontScale >= 170 || i === 0 || i === 3) && (
                  <Text
                    key={label}
                    style={[
                      styles.caption,
                      {
                        position: "absolute",
                        left: `${(i / 3) * 100}%`,
                        width: 40 * fontScale,
                        textAlign: "center",
                        transform: [{ translateX: "-50%" }],
                      },
                    ]}
                  >
                    {label}
                  </Text>
                ),
            )}
          </View>
        </View>
      )}
      {rows.map(({ month, title, label, count, range, empty }) => (
        <Pressable
          key={month}
          accessibilityLabel={label}
          accessibilityRole="button"
          onPress={() => onSelectMonth(month)}
          style={({ pressed }) => [
            styles.item,
            axis && !compact && styles.horizontal,
            pressed && styles.pressed,
          ]}
        >
          <View style={axis && !compact && { width: titleWidth }}>
            <Text style={styles.value}>{title}</Text>
            <Text style={styles.caption}>{count}</Text>
          </View>
          {!range ? (
            <Text style={styles.body}>{empty}</Text>
          ) : axis ? (
            <>
              <View
                {...hidden}
                style={[styles.track, { marginHorizontal: padding }, !compact && { flex: 1 }]}
              >
                {axis.ticks.map((tick, i) => (
                  <View
                    key={tick}
                    style={{
                      position: "absolute",
                      width: 1,
                      top: 0,
                      bottom: 0,
                      backgroundColor: grid,
                      left: `${(i / 3) * 100}%`,
                    }}
                  />
                ))}
                <View
                  testID={`range-${month}`}
                  style={[
                    styles.range,
                    {
                      position: "absolute",
                      left: `${axis.fraction(range.min.minutes) * 100}%`,
                      right: `${(1 - axis.fraction(range.max.minutes)) * 100}%`,
                    },
                  ]}
                />
                <View
                  testID={`mean-${month}`}
                  style={[
                    styles.mean,
                    {
                      position: "absolute",
                      left: `${axis.fraction(range.mean.minutes) * 100}%`,
                      marginLeft: -7,
                    },
                  ]}
                />
              </View>
              <View
                style={[styles.row, !compact && { width: meanWidth, justifyContent: "flex-end" }]}
              >
                <Text style={styles.value}>{range.mean.text}</Text>
                <Text style={styles.body}>›</Text>
              </View>
            </>
          ) : (
            <View style={[styles.row, { flexWrap: "wrap", columnGap: 16 }]}>
              <Text style={styles.body}>Minimum {range.min.text}</Text>
              <Text style={[styles.body, { color: gold }]}>Moyenne {range.mean.text}</Text>
              <Text style={styles.body}>Maximum {range.max.text}</Text>
            </View>
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 21, fontWeight: "700", color: ink, flexShrink: 1 },
  action: { fontSize: 16, fontWeight: "600", color: "#c8d6ff" },
  toggle: { minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" },
  pressed: { opacity: 0.72 },
  row: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%" },
  caption: {
    fontSize: 13,
    color: muted,
    fontVariant: ["tabular-nums"],
    fontWeight: "500",
    flexShrink: 1,
  },
  body: { fontSize: 16, color: muted, flexShrink: 1, fontVariant: ["tabular-nums"] },
  value: {
    fontSize: 16,
    color: ink,
    fontWeight: "600",
    flexShrink: 1,
    fontVariant: ["tabular-nums"],
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
    paddingVertical: 12,
  },
  dot: { height: 6, width: 6, borderRadius: 3, backgroundColor: blue },
  mean: {
    height: 14,
    width: 14,
    borderRadius: 7,
    backgroundColor: gold,
    borderWidth: 2,
    borderColor: night,
  },
  dash: { height: 2, width: 8, borderRadius: 1, backgroundColor: muted },
  ring: { height: 8, width: 8, borderRadius: 4, borderColor: "#e1c4ff", borderWidth: 1.5 },
  diamond: { height: 6, width: 6, backgroundColor: "#ffadad", transform: [{ rotate: "45deg" }] },
  range: { backgroundColor: blue, height: 8, borderRadius: 4 },
  track: { justifyContent: "center", minHeight: 36 },
  item: {
    minHeight: 54,
    flexDirection: "column",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: grid,
  },
  horizontal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 0,
    justifyContent: "space-between",
  },
  day: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  selected: { backgroundColor: "#1e2b4d", borderLeftWidth: 3, borderLeftColor: gold },
});
