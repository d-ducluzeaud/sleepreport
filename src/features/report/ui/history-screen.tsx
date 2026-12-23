import { useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { HistoryData } from "../history-data";
import { NightCalendar } from "./calendar";
import { MonthInsights } from "./month-insights";
import { duration, presentNight, type Night } from "./night";
import { Arrow, Badge, ReportScreen } from "./report-screen";
import sky from "./sky.jpg";
import { MonthChart, roundedTrendMinutes, SemesterChart } from "./trend-chart";

const labels = ["1 mois", "6 mois", "Calendrier"] as const;
type Mode = (typeof labels)[number];
const monthFormat = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" });
const dayFormat = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
function monthName(month: string) {
  const name = monthFormat.format(Date.parse(month + "-01"));
  return name.charAt(0).toUpperCase() + name.slice(1);
}
const semesters = ["Janvier – juin", "Juillet – décembre"] as const;
type Props = {
  data: HistoryData | "loading" | "error";
  onClose: () => void;
  onRetry: () => void;
};

export function HistoryScreen({ data, onClose, onRetry }: Props) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const page = Math.min(520, width - left - right);
  const compact = page / fontScale < 350;
  const [mode, setMode] = useState<Mode>("Calendrier");
  const [date, setDate] = useState("2026-12-13");
  const [list, setList] = useState(false);
  const [picker, setPicker] = useState(false);
  const [opened, setOpened] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const restore = useRef(false);
  const reveal = useRef(false);
  const content = useRef<React.ComponentRef<typeof View>>(null);
  const selection = useRef<React.ComponentRef<typeof View>>(null);
  const action = useRef<React.ComponentRef<typeof View>>(null);
  const year = typeof data === "string" ? null : data;
  const entry = year?.entries.get(date);
  const selected = useMemo(() => entry && presentNight(entry.window, entry.night), [entry]);
  const semester = mode === "6 mois";
  const monthIndex = Number(date.slice(5, 7)) - 1;
  const half = monthIndex < 6 ? 0 : 1;
  const month = year?.months[monthIndex];
  const period = semester ? year?.semesters[half] : month;
  // Measure the whole selected group against the scroll content. A list can
  // start below a variable-height header and its rows wrap with Dynamic Type.
  function showSelection() {
    const current = selection.current;
    if (!reveal.current || !content.current || !current) return;
    reveal.current = false;
    current.measureLayout(content.current, (_x, y, _width, groupHeight) => {
      if (current !== selection.current) return;
      const start = y - top - 16;
      const end = y + groupHeight - height + bottom + 20;
      scroll.current?.scrollTo({ y: Math.max(0, start, end), animated: false });
    });
  }
  const dates = {
    days: month?.days ?? [],
    selectedDate: date,
    onSelectDate(next: string) {
      reveal.current = true;
      if (next === date) showSelection();
      else setDate(next);
    },
    list,
    onListChange: setList,
    renderDay(row?: { date: string; button: React.ReactElement }) {
      // React Native Web starts observing layout at mount. Listen on the new
      // detail card while keeping the focused date button mounted.
      const day = row?.date ?? date;
      const active = day === date;
      return (
        <View
          key={day}
          testID={active ? "history-selection" : undefined}
          ref={active ? selection : null}
          collapsable={false}
        >
          {row?.button}
          {active && (
            <View
              testID="history-detail"
              onLayout={showSelection}
              style={[styles.card, row && { marginTop: 8, marginBottom: 12 }]}
            >
              {selected?.status === "ready" ? (
                <>
                  <Selection report={selected.report} compact={compact} />
                  <Pressable
                    ref={action}
                    onLayout={focusSelection}
                    accessibilityRole="button"
                    accessibilityLabel="Explorer ma nuit"
                    onPress={() => setOpened(true)}
                    style={({ pressed }) => [styles.row, styles.open, pressed && styles.dim]}
                  >
                    <Text style={styles.link}>Explorer ma nuit</Text>
                    <Text style={styles.link}>→</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text accessibilityRole="header" style={styles.subheading}>
                    {dayFormat.format(Date.parse(date))}
                  </Text>
                  <Text accessibilityLiveRegion="polite" style={styles.caption}>
                    {selected?.status === "conflict"
                      ? "Données incohérentes"
                      : "Aucune donnée pour cette nuit"}
                  </Text>
                </>
              )}
            </View>
          )}
        </View>
      );
    },
  };
  function chooseMonth(key: string) {
    const target = year?.months.find((m) => m.month === key);
    if (!target) return;
    const day = Math.min(Number(date.slice(-2)), target.days.length);
    setDate(key + "-" + String(day).padStart(2, "0"));
    setPicker(false);

    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function selectInsight(next: string) {
    restore.current = true;
    dates.onSelectDate(next);
    if (next === date) focusSelection();
  }
  function returnToSelection() {
    restore.current = true;
    reveal.current = true;
    setOpened(false);
  }
  function focusSelection() {
    if (!restore.current || !action.current) return;
    restore.current = false;
    if (typeof AccessibilityInfo.sendAccessibilityEvent === "function") {
      AccessibilityInfo.sendAccessibilityEvent(action.current, "focus");
    } else {
      action.current.focus();
    }
  }
  if (opened && selected?.status === "ready") {
    return <ReportScreen state={selected} trends={{ open: returnToSelection, back: true }} />;
  }
  const title = semester ? semesters[half] : monthName(date.slice(0, 7));
  const options = semester ? semesters : year?.months.map((m) => monthName(m.month));
  return (
    <View style={{ flex: 1, backgroundColor: "#0a1021", paddingLeft: left, paddingRight: right }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          width: "100%",
          maxWidth: 520,
          alignSelf: "center",
          paddingHorizontal: 20,
          paddingBottom: bottom + 20,
        }}
      >
        <View ref={content} collapsable={false}>
          <View
            style={{
              paddingTop: top + 8,
              minHeight: compact ? undefined : Math.max(272, page * 0.74),
              paddingBottom: 16,
            }}
          >
            {!compact && (
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: -20,
                  top: -36,
                  width: page,
                  height: (page * 350) / 390,
                }}
              >
                <Image
                  accessible={false}
                  source={sky}
                  style={{ width: "100%", height: "100%" }}
                  resizeMode="cover"
                />
                <View
                  style={[
                    StyleSheet.absoluteFill,
                    {
                      backgroundImage:
                        "linear-gradient(to right, rgba(10,16,33,0.42) 0%, rgba(10,16,33,0.52) 60%, rgba(10,16,33,0) 75%)",
                    },
                  ]}
                />
              </View>
            )}
            <View style={[styles.row, { marginBottom: 12 }]}>
              <View style={[styles.row, { gap: 10 }]}>
                <Arrow label="Retour à ma nuit" onPress={onClose} />
                <Text accessibilityRole="header" style={styles.heading}>
                  Tendances
                </Text>
              </View>
              <Badge />
            </View>
            {period && (
              <View style={{ alignItems: "flex-start" }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={"Changer de période, " + title + " 2026"}
                  aria-expanded={picker}
                  onPress={() => setPicker(!picker)}
                  style={({ pressed }) => [styles.period, pressed && styles.dim]}
                >
                  <Text
                    style={mode === "Calendrier" && !compact ? styles.month : styles.subheading}
                  >
                    {title}
                    {mode === "Calendrier" ? "" : " 2026"}
                  </Text>
                  <View
                    style={[
                      styles.chevron,
                      { transform: [{ rotate: picker ? "-45deg" : "135deg" }] },
                    ]}
                  />
                </Pressable>
                {mode === "Calendrier" ? (
                  <Text style={styles.year}>2026</Text>
                ) : (
                  "mean" in period && <Average minutes={period.mean} compact={compact} />
                )}
                <Text style={styles.count}>
                  {period.count
                    ? `${period.count} ${period.count === 1 ? "nuit complète" : "nuits complètes"} sur ${period.days.length}`
                    : "Aucune nuit complète"}
                </Text>
              </View>
            )}
          </View>
          {!year || !period ? (
            <View>
              <Text
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                style={styles.heading}
              >
                {data === "error"
                  ? "Impossible de charger les tendances"
                  : "Chargement des tendances…"}
              </Text>
              {data === "error" && (
                <Pressable
                  accessibilityRole="button"
                  onPress={onRetry}
                  style={({ pressed }) => [styles.choice, pressed && styles.dim]}
                >
                  <Text style={styles.link}>Réessayer</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <>
              {picker && options && (
                <View style={[styles.choices, compact && { flexDirection: "column" }]}>
                  {options.map((name, i) => {
                    const active = i === (semester ? half : monthIndex);
                    return (
                      <Pressable
                        key={name}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        aria-pressed={active}
                        onPress={() => {
                          if (semester) {
                            const target = year.months[i * 6 + (monthIndex % 6)]!;
                            chooseMonth(target.month);
                          } else chooseMonth(year.months[i]!.month);
                        }}
                        style={({ pressed }) => [
                          styles.choice,
                          !compact && { width: "50%" },
                          active && styles.active,
                          pressed && styles.dim,
                        ]}
                      >
                        <Text style={[styles.link, active && styles.ink]}>{name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
              <View
                style={[styles.segmented, compact && { flexDirection: "column", borderRadius: 22 }]}
              >
                {labels.map((label) => (
                  <Pressable
                    key={label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: label === mode }}
                    aria-pressed={label === mode}
                    onPress={() => {
                      setPicker(false);
                      setMode(label);
                    }}
                    style={({ pressed }) => [
                      styles.choice,
                      !compact && { flex: 1 },
                      label === mode && styles.active,
                      pressed && styles.dim,
                    ]}
                  >
                    <Text style={[styles.segmentLabel, label === mode && styles.ink]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              {mode === "Calendrier" ? (
                <NightCalendar {...dates} />
              ) : semester ? (
                <SemesterChart
                  months={year.months.slice(half * 6, half * 6 + 6)}
                  list={list}
                  onListChange={setList}
                  onSelectMonth={(key) => {
                    chooseMonth(key);
                    setMode("1 mois");
                  }}
                />
              ) : (
                <>
                  <MonthChart {...dates} />
                  <MonthInsights year={year} monthIndex={monthIndex} onSelectDate={selectInsight} />
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: top + 8,
          backgroundImage:
            "linear-gradient(to bottom, #0a1021 0%, #0a1021 80%, rgba(10,16,33,0) 100%)",
        }}
      />
    </View>
  );
}

function Average({ minutes, compact }: { minutes: number; compact: boolean }) {
  const rounded = roundedTrendMinutes(minutes);
  const short = rounded > 0 && rounded < 1 ? duration(rounded * 60_000) : null;
  const hours = Math.floor(rounded / 60);
  const rest = String(rounded % 60).padStart(2, "0");
  const label = short?.spoken ?? `${hours} h ${rest}`;
  return (
    <View accessible accessibilityLabel={`${label} de sommeil moyen par nuit`}>
      <Text style={[styles.average, compact && { fontSize: 38, letterSpacing: -1 }]}>
        {short ? (
          short.text
        ) : (
          <>
            {hours}
            <Text style={{ fontSize: compact ? 22 : 30, letterSpacing: 0 }}> h </Text>
            {rest}
          </>
        )}
      </Text>
      <Text style={styles.subheading}>Sommeil moyen par nuit</Text>
    </View>
  );
}

function Selection({ report, compact }: { report: Night; compact: boolean }) {
  return (
    <>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.subheading}>
        {report.title}
      </Text>
      {report.status === "complete" ? (
        <View
          style={[
            styles.row,
            { justifyContent: "flex-start" },
            compact && { flexDirection: "column", alignItems: "flex-start" },
          ]}
        >
          <View style={[{ gap: 2 }, !compact && { flex: 1 }]}>
            <Text style={styles.total}>{report.total.text}</Text>
            <Text style={styles.caption}>Sommeil enregistré</Text>
          </View>
          <View style={[{ gap: 6 }, !compact && styles.range]}>
            <Text style={styles.subheading}>
              {report.start} – {report.end}
            </Text>
            <Text style={styles.caption}>{report.phases.awake.text} d’éveil</Text>
          </View>
        </View>
      ) : (
        <>
          <Text style={styles.caption}>Nuit incomplète</Text>
          {report.missing && <Text style={styles.caption}>{report.missing.text} sans données</Text>}
          {report.unknown && (
            <Text style={styles.caption}>{report.unknown.text} de phase inconnue</Text>
          )}
        </>
      )}
    </>
  );
}

const white = "#f7f8ff";
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heading: { fontSize: 20, fontWeight: "700", color: white, letterSpacing: -0.6, flexShrink: 1 },
  subheading: { fontSize: 16, fontWeight: "600", color: white, flexShrink: 1 },
  period: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 12 },
  month: { fontSize: 32, letterSpacing: -1, fontWeight: "700", color: white, flexShrink: 1 },
  year: { fontSize: 26, fontWeight: "500", color: white },
  average: {
    fontSize: 62,
    fontWeight: "600",
    letterSpacing: -3,
    color: white,
    fontVariant: ["tabular-nums"],
  },
  count: { fontSize: 14.5, color: "#edf1ff", marginTop: 8, fontWeight: "500" },
  chevron: { height: 10, width: 10, borderTopWidth: 2, borderRightWidth: 2, borderColor: white },
  dim: { opacity: 0.65 },
  segmented: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "#ffffff15",
    backgroundColor: "#18223c",
    marginBottom: 14,
  },
  choice: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    paddingVertical: 6,
  },
  segmentLabel: { fontSize: 15, fontWeight: "600", color: "#dee5ff" },
  ink: { color: "#0b1532", fontWeight: "700" },
  active: { backgroundColor: "#c9d6ff" },
  choices: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: "#18223c",
    borderRadius: 22,
    padding: 6,
    marginBottom: 14,
  },
  card: {
    backgroundColor: "#18223c",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#e4e6ff10",
    borderCurve: "continuous",
    gap: 10,
    paddingHorizontal: 17,
    paddingTop: 16,
    paddingBottom: 8,
    marginTop: 20,
  },
  total: { fontSize: 26, fontWeight: "600", color: white, fontVariant: ["tabular-nums"] },
  caption: { fontSize: 13.5, color: "#cbd4ed" },
  range: { flex: 1, paddingLeft: 14, borderLeftWidth: 1, borderColor: "#ffffff20" },
  open: { minHeight: 44, paddingTop: 8, borderTopWidth: 1, borderColor: "#ffffff20" },
  link: { fontSize: 16, fontWeight: "600", color: "#c9d6ff", flexShrink: 1 },
});
