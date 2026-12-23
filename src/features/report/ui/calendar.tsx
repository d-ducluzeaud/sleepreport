import { duration } from "./night";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

type Day = {
  date: string;
  status: "complete" | "incomplete" | "empty" | "absent" | "conflict";
  minutes?: number;
};

type Props = {
  days: readonly Day[];
  selectedDate: string;
  selectedContent?: (row?: React.ReactElement) => React.ReactNode;
  onSelectDate: (date: string) => void;
  list: boolean;
  onListChange: (list: boolean) => void;
};

const weekdays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const target = 44;
// These are civil dates, not instants. Keep ISO mornings intact in any device zone.
const fullDate = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });
const labels = {
  complete: "Complète",
  incomplete: "Incomplète",
  empty: "Sans données",
  conflict: "Données incohérentes",
};

function symbol(day: Day) {
  return day.status === "absent" ? "empty" : day.status;
}

function describe(day: Day) {
  const status = symbol(day);
  const { minutes } = day;
  if (status !== "complete" || minutes === undefined) {
    const text = status === "incomplete" ? "Nuit incomplète" : labels[status];
    return { text, spoken: text };
  }
  const { text, spoken } = duration(minutes * 60_000);
  return { text, spoken: spoken + " de sommeil enregistré" };
}

function Mode({ list, onListChange }: Pick<Props, "list" | "onListChange">) {
  return (
    <View style={styles.mode}>
      {["Grille", "Liste"].map((label) => {
        const isList = label === "Liste";
        const selected = list === isList;
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onListChange(isList)}
            style={({ pressed }) => [
              styles.target,
              styles.segment,
              selected && styles.active,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.modeLabel, selected && styles.ink]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Mark({ kind, selected = false }: { kind: keyof typeof labels; selected?: boolean }) {
  return (
    <View style={styles.marker}>
      <View
        style={[
          styles[kind],
          selected && (kind === "incomplete" ? styles.darkRing : styles.darkMark),
        ]}
      />
    </View>
  );
}

function Grid({ days, buttons }: { days: readonly Day[]; buttons: React.ReactElement[] }) {
  const offset = days[0] ? (new Date(days[0].date).getUTCDay() + 6) % 7 : 0;
  const weeks = Math.ceil((offset + days.length) / 7);
  const kinds = new Set(days.map(symbol));
  return (
    <View>
      <View
        style={styles.week}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {weekdays.map((name) => (
          <Text key={name} style={styles.weekday}>
            {name}
          </Text>
        ))}
      </View>
      {Array.from({ length: weeks }, (_, week) => (
        <View key={week} testID={`calendar-week-${week}`} style={styles.week}>
          {weekdays.map(
            (name, column) =>
              buttons[week * 7 + column - offset] ?? (
                <View key={name} style={[styles.target, styles.cell]} />
              ),
          )}
        </View>
      ))}
      <View style={styles.legend}>
        {(["complete", "incomplete", "empty", "conflict"] as const)
          .filter((kind) => kinds.has(kind))
          .map((kind) => (
            <View key={kind} style={styles.key}>
              <Mark kind={kind} />
              <Text style={styles.caption}>{labels[kind]}</Text>
            </View>
          ))}
      </View>
    </View>
  );
}

export function NightCalendar({
  days,
  selectedDate,
  onSelectDate,
  list,
  onListChange,
  selectedContent,
}: Props) {
  const { width, fontScale } = useWindowDimensions();
  const [available, setAvailable] = useState(width - 40);
  const canShowGrid = available >= target * 7 && fontScale <= 1.2;
  const showList = list || !canShowGrid;
  const buttons = days.map((day) => {
    const morning = new Date(day.date);
    const date = fullDate.format(morning);
    const selected = day.date === selectedDate;
    const value = describe(day);
    const number = morning.getUTCDate();
    const name = showList ? weekday.format(morning) : "";
    const button = (
      <Pressable
        key={day.date}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        aria-pressed={selected}
        accessibilityLabel={`${date}, ${value.spoken}`}
        onPress={() => onSelectDate(day.date)}
        style={({ pressed }) => [
          styles.target,
          showList ? styles.row : styles.cell,
          showList && !canShowGrid && styles.stacked,
          selected && styles.selected,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.number, selected && styles.ink]}>
          {showList ? name.charAt(0).toUpperCase() + name.slice(1) + " " + number : number}
        </Text>
        {showList ? (
          <Text style={[styles.value, selected && styles.ink]}>{value.text}</Text>
        ) : (
          <Mark kind={symbol(day)} selected={selected} />
        )}
      </Pressable>
    );
    return selected && showList && selectedContent ? (
      <Fragment key={day.date}>{selectedContent(button)}</Fragment>
    ) : (
      button
    );
  });

  return (
    <>
      <View
        testID="night-calendar"
        onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)}
        style={{ gap: 12 }}
      >
        {canShowGrid && <Mode list={list} onListChange={onListChange} />}
        {showList ? <View>{buttons}</View> : <Grid days={days} buttons={buttons} />}
      </View>
      {!showList && selectedContent?.()}
    </>
  );
}

const ink = "#0b1532";
const muted = "#c4cce1";
const styles = StyleSheet.create({
  target: { minWidth: target, minHeight: target, alignItems: "center", justifyContent: "center" },
  mode: {
    alignSelf: "center",
    flexDirection: "row",
    width: "68%",
    padding: 3,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "#ffffff15",
    backgroundColor: "#18223c",
  },
  segment: { flex: 1, borderRadius: 24 },
  modeLabel: { color: "#cad3ef", fontSize: 15, fontWeight: "600" },
  active: { backgroundColor: "#c9d6ff" },
  ink: { color: ink, fontWeight: "700" },
  pressed: { opacity: 0.72 },
  week: { flexDirection: "row" },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "600",
    color: muted,
    paddingBottom: 8,
  },
  cell: { flex: 1, gap: 4, paddingVertical: 8, borderRadius: 18, borderCurve: "continuous" },
  number: { fontSize: 17, fontWeight: "500", color: "#f7f8ff", fontVariant: ["tabular-nums"] },
  selected: { backgroundColor: "#ffdc9b" },
  marker: { width: 10, height: 9, alignItems: "center", justifyContent: "center" },
  complete: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#a5c5ff" },
  incomplete: { width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: "#dab1fd" },
  empty: { width: 9, height: 2, borderRadius: 1, backgroundColor: muted },
  conflict: { width: 7, height: 7, backgroundColor: "#ffb478", transform: [{ rotate: "45deg" }] },
  darkMark: { backgroundColor: ink },
  darkRing: { borderColor: ink },
  legend: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    columnGap: 16,
    rowGap: 8,
    paddingTop: 14,
  },
  key: { flexDirection: "row", alignItems: "center", gap: 5 },
  caption: { fontSize: 13, fontWeight: "600", color: muted },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#ffffff15",
    borderRadius: 14,
    borderCurve: "continuous",
  },
  stacked: { flexDirection: "column", alignItems: "stretch" },
  value: {
    fontSize: 15,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    color: muted,
    flexShrink: 1,
  },
});
