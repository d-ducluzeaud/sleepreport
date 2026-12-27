import { useRef, useState } from "react";
import {
  AccessibilityInfo,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import logo from "./logo.png";
import type { Night } from "./night";
import { phases, periodStyles } from "./phases";
import onsetIcon from "./onset.png";
import sky from "./sky.jpg";
import { Timeline } from "./timeline";
import wakeIcon from "./wake.png";

const messages = {
  loading: "Chargement de la nuit…",
  empty: "Aucune donnée pour cette nuit",
  conflict: "Données incohérentes",
  error: "Impossible de charger la nuit",
};

type State =
  | { status: "ready"; report: Night }
  | { status: "loading" | "empty" | "conflict" }
  | { status: "error"; onRetry: () => void };

type Trends = { open: () => void; back?: boolean };
export type NightLink = { title: string; date: string; onPress: () => void };

export function ReportScreen({
  state,
  trends,
  links,
}: {
  state: State;
  trends?: Trends | undefined;
  links?: readonly NightLink[] | undefined;
}) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const [pageWidth, setPageWidth] = useState(390);
  const compact = pageWidth / fontScale < 350;
  const layout = { top, compact, pageWidth, trends, links };
  return (
    <View
      testID="report"
      onLayout={({ nativeEvent }) =>
        setPageWidth(Math.min(520, nativeEvent.layout.width - left - right))
      }
      style={{ flex: 1, backgroundColor: "#0a1021", paddingLeft: left, paddingRight: right }}
    >
      {state.status === "ready" ? (
        <NightView key={state.report.date} report={state.report} layout={layout} bottom={bottom} />
      ) : (
        <ScrollView
          contentContainerStyle={{
            width: "100%",
            maxWidth: 520,
            alignSelf: "center",
            paddingBottom: bottom + 24,
          }}
        >
          <Hero layout={layout} />
          <View style={styles.inset}>
            <Text
              selectable
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={styles.heading}
            >
              {messages[state.status]}
            </Text>
            {state.status === "error" && <Action label="Réessayer" onPress={state.onRetry} />}
          </View>
        </ScrollView>
      )}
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

type Layout = {
  top: number;
  compact: boolean;
  pageWidth: number;
  trends: Trends | undefined;
  links: readonly NightLink[] | undefined;
};

type DetailOpening = { index: number; revealCard: boolean };

function NightView({ report, layout, bottom }: { report: Night; layout: Layout; bottom: number }) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [opened, setOpened] = useState<DetailOpening | null>(null);
  const { compact, top } = layout;
  const clockChange = report.periods.find((period) => period.clockChange)?.clockChange;
  const explore = () => setOpened({ index: report.periods.length > 1 ? 1 : 0, revealCard: false });
  return (
    <>
      {opened !== null && (
        <View
          style={[styles.page, styles.inset, styles.row, { paddingTop: top + 8, paddingBottom: 8 }]}
        >
          <Arrow label="Retour au résumé" onPress={() => setOpened(null)} text="Résumé" />
          {!compact && (
            <>
              <Text accessibilityRole="header" style={styles.title}>
                Ma nuit
              </Text>
              <Badge />
            </>
          )}
        </View>
      )}
      <ScrollView
        ref={scroll}
        testID="report-scroll"
        key={opened === null ? "summary" : "details"}
        contentContainerStyle={[styles.page, { paddingBottom: Math.max(bottom, 24) }]}
      >
        {opened !== null ? (
          <View style={styles.inset}>
            {compact && (
              <View style={[styles.row, { marginBottom: 12 }]}>
                <Text accessibilityRole="header" style={styles.title}>
                  Ma nuit
                </Text>
                <Badge />
              </View>
            )}
            <Text selectable style={styles.date}>
              {report.date}
            </Text>
            <Summary report={report} compact={compact} detail />
            <Details
              key={report.periods.map((period) => period.startMs).join(",")}
              compact={compact}
              report={report}
              opening={opened}
              show={(y) => scroll.current?.scrollTo({ y, animated: false })}
            />
          </View>
        ) : (
          <>
            <Hero layout={layout} report={report} />
            <View style={styles.inset}>
              <Summary report={report} compact={compact} />
              {clockChange && (
                <Text selectable style={[styles.caption, { marginTop: 8, textAlign: "center" }]}>
                  {clockChange}
                </Text>
              )}
              <View style={[styles.row, { marginTop: 9, gap: 4 }]}>
                <Text
                  accessibilityRole="header"
                  style={[styles.heading, { marginTop: 0, marginBottom: 0 }]}
                >
                  Phases de la nuit
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Explorer ma nuit"
                  onPress={explore}
                  style={({ pressed }) => [styles.explore, pressed && { opacity: 0.6 }]}
                >
                  <Text style={{ color: exploreColor, fontSize: 15, fontWeight: "600" }}>
                    Explorer
                  </Text>
                  <View accessible={false} style={styles.exploreChevron} />
                </Pressable>
              </View>
              <Timeline
                report={report}
                compact={compact}
                choose={(index) => setOpened({ index, revealCard: compact })}
                activate={explore}
              />
              <View style={{ marginTop: 6 }}>
                {(["light", "deep", "rem", "awake"] as const).map(
                  (key) =>
                    report.phases[key] && (
                      <View
                        key={key}
                        accessible
                        accessibilityLabel={`${phases[key].label}, ${report.phases[key].spoken}`}
                        style={[styles.row, { minHeight: 36 }]}
                      >
                        <View style={styles.inline}>
                          <Dot color={phases[key].color} />
                          <Text selectable style={styles.body}>
                            {phases[key].label}
                          </Text>
                        </View>
                        <Text selectable style={styles.bold}>
                          {report.phases[key].text}
                        </Text>
                      </View>
                    ),
                )}
              </View>
              {layout.links && (
                <View style={[styles.card, { marginTop: 16, paddingHorizontal: 16 }]}>
                  {layout.links.map(({ title, date, onPress }, index) => (
                    <Pressable
                      key={title}
                      accessibilityRole="button"
                      accessibilityLabel={`${title}, ${date}`}
                      onPress={onPress}
                      style={({ pressed }) => [
                        styles.row,
                        styles.nightLink,
                        index > 0 && { borderTopWidth: 1 },
                        pressed && { opacity: 0.6 },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.bold}>{title}</Text>
                        <Text style={styles.caption}>{date}</Text>
                      </View>
                      <View accessible={false} style={styles.exploreChevron} />
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </>
  );
}

export function Badge() {
  return <Text style={styles.badge}>Données simulées</Text>;
}

function Hero({ layout, report }: { layout: Layout; report?: Night }) {
  const { top, compact, pageWidth } = layout;
  const size = Math.min(82, pageWidth * 0.2);
  const height = (pageWidth * 350) / 390;
  return (
    <View style={[styles.inset, { paddingTop: Math.max(top, 40) + 14, minHeight: height - 14 }]}>
      {!compact && (
        <>
          <Image
            accessible={false}
            testID="night-sky"
            source={sky}
            style={{ position: "absolute", width: pageWidth, height, left: 0, top: -14 }}
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 0,
              top: -14,
              width: pageWidth,
              height,
              backgroundImage:
                "linear-gradient(to right, rgba(10,16,33,0.32) 0%, rgba(10,16,33,0.52) 46%, rgba(10,16,33,0) 66%)",
            }}
          />
        </>
      )}
      <View
        style={[
          styles.row,
          compact && {
            alignSelf: "flex-start",
            alignItems: "flex-start",
            flexDirection: "column",
            marginBottom: 14,
          },
        ]}
      >
        <View style={styles.inline}>
          <Image accessible={false} source={logo} style={{ height: 26, width: 26 }} />
          <Text accessibilityRole="header" style={styles.title}>
            SleepReport
          </Text>
        </View>
        <Badge />
      </View>
      {compact && (
        <Image
          accessible={false}
          testID="night-sky"
          source={sky}
          style={{ alignSelf: "center", width: pageWidth, height: pageWidth * 0.45 }}
        />
      )}
      {report && (
        <View style={{ marginTop: compact ? 14 : 25 }}>
          <Text
            selectable
            style={[
              styles.date,
              { marginBottom: 0, color: "#eff2ff" },
              !compact && { maxWidth: "65%" },
            ]}
          >
            {report.title}
          </Text>
          {report.status === "complete" && (
            <View accessible accessibilityLabel={report.total.spoken}>
              <Text
                selectable
                style={[
                  styles.time,
                  { fontSize: compact ? 42 : size, letterSpacing: compact ? -1 : -4 },
                ]}
              >
                {report.total.parts ? (
                  <>
                    {report.total.parts.hours}
                    <Text style={{ fontSize: compact ? 22 : size * 0.46, letterSpacing: 0 }}>
                      {" "}
                      h{" "}
                    </Text>
                    {report.total.parts.minutes}
                  </>
                ) : (
                  report.total.text
                )}
              </Text>
              <Text selectable style={[styles.bold, { marginBottom: 16 }]}>
                Sommeil enregistré
              </Text>
            </View>
          )}
        </View>
      )}
      {layout.trends && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={layout.trends.back ? "Retour aux tendances" : "Tendances"}
          onPress={layout.trends.open}
          style={({ pressed }) => [styles.trends, pressed && { opacity: 0.65 }]}
        >
          {layout.trends.back ? (
            <View style={[styles.exploreChevron, { transform: [{ rotate: "-135deg" }] }]} />
          ) : (
            <View
              accessible={false}
              style={{ flexDirection: "row", gap: 3, alignItems: "flex-end" }}
            >
              {[7, 14, 10, 17].map((height) => (
                <View
                  key={height}
                  style={{ height, width: 3, borderRadius: 2, backgroundColor: exploreColor }}
                />
              ))}
            </View>
          )}
          <Text style={{ color: "#eaf0ff", fontSize: 15, fontWeight: "600" }}>Tendances</Text>
          {!layout.trends.back && <View style={styles.exploreChevron} />}
        </Pressable>
      )}
    </View>
  );
}

function Summary({
  report,
  compact,
  detail = false,
}: {
  report: Night;
  compact: boolean;
  detail?: boolean;
}) {
  if (report.status === "incomplete") {
    return (
      <View style={[styles.card, { padding: 16, gap: 8 }]}>
        <Text accessibilityRole="header" style={styles.bold}>
          Nuit incomplète
        </Text>
        {report.missing && (
          <Text
            selectable
            accessibilityLabel={`Durée sans données, ${report.missing.spoken}`}
            style={styles.body}
          >
            Durée sans données : {report.missing.text}
          </Text>
        )}
        {report.unknown && (
          <Text
            selectable
            accessibilityLabel={`Phase inconnue, ${report.unknown.spoken}`}
            style={styles.body}
          >
            Phase inconnue : {report.unknown.text}
          </Text>
        )}
        <Text style={styles.caption}>Heures d’endormissement et de réveil inconnues</Text>
      </View>
    );
  }
  return (
    <View style={[styles.card, { paddingVertical: 13 }]}>
      {report.sleep ? (
        <View style={{ flexDirection: compact ? "column" : "row", gap: compact ? 12 : 0 }}>
          <View
            accessible
            accessibilityLabel={`Endormissement à ${report.sleep.onset}`}
            style={[styles.moment, !compact && { flex: 0.54 }]}
          >
            <Image accessible={false} style={styles.icon} source={onsetIcon} />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.caption}>Endormissement</Text>
              <Text selectable style={styles.clock}>
                {report.sleep.onset}
              </Text>
            </View>
          </View>
          <View
            accessible
            accessibilityLabel={`Réveil à ${report.sleep.wake}`}
            style={[
              styles.moment,
              !compact && { flex: 0.46, borderLeftWidth: 1, borderColor: "#fafaff20" },
            ]}
          >
            <Image accessible={false} style={styles.icon} source={wakeIcon} />
            <View style={{ flexShrink: 1 }}>
              <Text style={styles.caption}>Réveil</Text>
              <Text selectable style={styles.clock}>
                {report.sleep.wake}
              </Text>
            </View>
          </View>
        </View>
      ) : (
        <Text style={[styles.bold, { textAlign: "center" }]}>Aucun sommeil enregistré</Text>
      )}
      <View style={styles.totals}>
        {detail ? (
          <>
            <View accessible accessibilityLabel={report.total.spoken} style={styles.inline}>
              <Text style={styles.caption}>Sommeil</Text>
              <Text selectable style={styles.total}>
                {report.total.text}
              </Text>
            </View>
            {!compact && (
              <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: "#a0aec9" }} />
            )}
            <View
              accessible
              accessibilityLabel={`Temps d’éveil, ${report.phases.awake.spoken}`}
              style={styles.inline}
            >
              <Text style={styles.caption}>Éveil</Text>
              <Text selectable style={styles.total}>
                {report.phases.awake.text}
              </Text>
            </View>
          </>
        ) : (
          <Text
            selectable
            accessibilityLabel={`${report.observed.spoken} d’observation, dont ${report.phases.awake.spoken} d’éveil`}
            style={[styles.caption, { textAlign: "center" }]}
          >
            <Text style={styles.total}>{report.observed.text}</Text>
            {" d’observation, dont "}
            <Text style={styles.total}>{report.phases.awake.text}</Text>
            {" d’éveil"}
          </Text>
        )}
      </View>
    </View>
  );
}

function Dot({ color }: { color: string }) {
  return <View style={{ width: 10, height: 10, borderRadius: 4, backgroundColor: color }} />;
}

function periodPosition(index: number, count: number) {
  return `Période ${index + 1} sur ${count}`;
}

function periodDetail(report: Night, period: Night["periods"][number], index: number) {
  const { phase, range, duration } = period;
  const label = `${periodPosition(index, report.periods.length)}, ${periodStyles[phase].label}, ${range}, ${duration.spoken}`;
  if (
    report.status !== "complete" ||
    phase === "missing" ||
    phase === "unknown" ||
    !report.periods.some((other) => other.phase === phase && other.startMs !== period.startMs)
  ) {
    return { label, comparison: null };
  }
  const total = report.phases[phase];
  return {
    label: `${label} sur ${total.spoken} cette nuit`,
    comparison: `sur ${total.text} cette nuit`,
  };
}

function periodAccessibility(label: string, clockChange?: string) {
  if (!clockChange) return { accessibilityLabel: label };
  // React Native Web drops accessibilityValue from the rendered element.
  return Platform.OS === "web"
    ? { accessibilityLabel: `${label}. ${clockChange}` }
    : { accessibilityLabel: label, accessibilityValue: { text: clockChange } };
}

function Details({
  report,
  opening,
  show,
  compact,
}: {
  report: Night;
  opening: DetailOpening;
  show: (y: number) => void;
  compact: boolean;
}) {
  const [index, setIndex] = useState(report.periods[opening.index] ? opening.index : 0);
  const revealOnLayout = useRef(opening.revealCard);
  const period = report.periods[index] ?? report.periods[0];
  const phase = periodStyles[period.phase];
  const detail = periodDetail(report, period, index);
  const count = report.periods.length;
  function choose(next: number) {
    const selected = report.periods[next];
    if (!selected) return;
    setIndex(next);
    const { label } = periodDetail(report, selected, next);
    AccessibilityInfo.announceForAccessibility(
      selected.clockChange ? `${label}. ${selected.clockChange}` : label,
    );
  }
  const cardY = useRef(0);
  return (
    <>
      <Text accessibilityRole="header" style={styles.heading}>
        Chronologie
      </Text>
      <Timeline
        report={report}
        compact={compact}
        selected={index}
        choose={(next) => {
          choose(next);
          if (compact) show(cardY.current);
        }}
        activate={() => {
          choose(index);
          show(cardY.current);
        }}
      />
      <View
        accessible
        accessibilityLiveRegion="polite"
        {...periodAccessibility(detail.label, period.clockChange)}
        onLayout={(event) => {
          cardY.current = event.nativeEvent.layout.y;
          if (revealOnLayout.current) {
            revealOnLayout.current = false;
            show(cardY.current);
          }
        }}
        style={[
          styles.row,
          styles.card,
          { paddingVertical: 16, paddingHorizontal: 12, marginTop: 8 },
          compact && { flexDirection: "column", alignItems: "flex-start" },
        ]}
      >
        <View style={[{ gap: 6 }, !compact && { flex: 1 }]}>
          <View style={[styles.inline, { flexWrap: "nowrap" }]}>
            <Dot color={phase.color} />
            <Text selectable style={styles.bold}>
              {phase.label}
            </Text>
          </View>
          <Text selectable style={styles.body}>
            {period.range}
          </Text>
        </View>
        <View style={{ alignItems: compact ? "flex-start" : "flex-end", gap: 2, maxWidth: "100%" }}>
          <Text selectable style={[styles.bold, { fontSize: 24 }]}>
            {period.duration.text}
          </Text>
          {detail.comparison && (
            <Text selectable style={styles.caption}>
              {detail.comparison}
            </Text>
          )}
        </View>
        {period.clockChange && (
          <Text selectable style={[styles.caption, { width: "100%" }]}>
            {period.clockChange}
          </Text>
        )}
      </View>
      <View style={[styles.row, { marginTop: 13 }]}>
        <Arrow
          label="Période précédente"
          disabled={index === 0}
          onPress={() => choose(index - 1)}
        />
        <View
          collapsable={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={styles.muted}>{periodPosition(index, count)}</Text>
        </View>
        <Arrow
          label="Période suivante"
          next
          disabled={index === count - 1}
          onPress={() => choose(index + 1)}
        />
      </View>
      <Text accessibilityRole="header" style={styles.heading}>
        Toutes les périodes
      </Text>
      {report.periods.map(({ startMs, phase, range, duration, clockChange }, i) => {
        const { color, label, short } = periodStyles[phase];
        const selected = index === i;
        return (
          <Pressable
            key={startMs}
            accessibilityRole="button"
            {...periodAccessibility(
              `${periodPosition(i, count)}, ${range}, ${label}, ${duration.spoken}`,
              clockChange,
            )}
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => {
              choose(i);
              show(cardY.current);
            }}
            style={[styles.inline, styles.period, selected && styles.selected]}
          >
            <Dot color={color} />
            <Text style={styles.muted}>{range}</Text>
            <Text style={[styles.item, selected && { color }]}>{short}</Text>
            <Text style={[styles.item, { marginLeft: "auto", fontWeight: "600" }]}>
              {duration.text}
            </Text>
            {clockChange && <Text style={[styles.caption, { width: "100%" }]}>{clockChange}</Text>}
          </Pressable>
        );
      })}
    </>
  );
}

export function Arrow({
  label,
  onPress,
  text,
  next = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  text?: string;
  next?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.arrow,
        text && styles.back,
        { opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}
    >
      <View
        style={{
          width: 10,
          height: 10,
          borderTopWidth: 2,
          borderRightWidth: 2,
          borderColor: "white",
          transform: [{ rotate: next ? "45deg" : "-135deg" }],
        }}
      />
      {text && <Text style={styles.bold}>{text}</Text>}
    </Pressable>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.78 }]}
    >
      <Text style={{ color: "#0b1532", fontSize: 17, fontWeight: "700", textAlign: "center" }}>
        {label}
        {"\u00a0→"}
      </Text>
    </Pressable>
  );
}

const exploreColor = "#b5c5ff";

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 520, alignSelf: "center" },
  inset: { paddingHorizontal: "5.65%" },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    flexWrap: "wrap",
    maxWidth: "100%",
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontSize: 19.5,
    fontWeight: "700",
    letterSpacing: -0.7,
    color: "#f7f8ff",
    flexShrink: 1,
  },
  badge: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#ebecff",
    borderRadius: 18,
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#303961",
    borderWidth: 1,
    borderColor: "#e8e9ff1a",
  },
  date: { fontSize: 15.5, fontWeight: "500", marginBottom: 16, color: "#cad3ef" },
  time: { color: "#f7f8ff", fontWeight: "600", fontVariant: ["tabular-nums"] },
  body: { color: "#f7f8ff", fontSize: 16, fontWeight: "500", flexShrink: 1 },
  bold: {
    color: "#f7f8ff",
    fontSize: 16,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    flexShrink: 1,
  },
  heading: {
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: -0.7,
    color: "#f7f8ff",
    marginTop: 21,
    marginBottom: 10,
  },
  card: {
    backgroundColor: "#18223c",
    borderWidth: 1,
    borderColor: "#e4e6ff10",
    borderRadius: 22,
    borderCurve: "continuous",
  },
  moment: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingHorizontal: 6,
  },
  icon: { height: 23, width: 23 },
  caption: { color: "#c3cae0", fontSize: 13.5, fontWeight: "500" },
  clock: {
    color: "#f7f8ff",
    fontSize: 22,
    fontWeight: "600",
    marginTop: 3,
    fontVariant: ["tabular-nums"],
  },
  totals: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    marginHorizontal: "6%",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: "#ffffff15",
  },
  total: { color: "#f7f8ff", fontWeight: "600", fontSize: 13.5, fontVariant: ["tabular-nums"] },
  trends: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 15,
    paddingVertical: 6,
    gap: 9,
    backgroundColor: "#172240ed",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#e4e6ff30",
    marginBottom: 8,
  },
  nightLink: { minHeight: 44, paddingVertical: 13, borderColor: "#ffffff15", flexWrap: "nowrap" },
  explore: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  exploreChevron: {
    width: 8,
    height: 8,
    borderTopWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: exploreColor,
    transform: [{ rotate: "45deg" }],
  },
  action: {
    marginTop: 13,
    borderRadius: 28,
    minHeight: 54,
    padding: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#c9d6ff",
  },
  arrow: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff10",
  },
  back: { flexDirection: "row", paddingHorizontal: 14, paddingVertical: 6, gap: 4 },
  period: {
    minHeight: 51,
    borderBottomWidth: 1,
    borderColor: "#ffffff14",
    paddingVertical: 10,
    paddingHorizontal: 3,
  },
  item: { color: "#f7f8ff", fontSize: 14.5, fontVariant: ["tabular-nums"] },
  muted: { color: "#c4cce1", fontSize: 14.5, fontVariant: ["tabular-nums"] },
  selected: { backgroundColor: "#ffffff08", borderLeftWidth: 3, borderLeftColor: "#fff" },
});
