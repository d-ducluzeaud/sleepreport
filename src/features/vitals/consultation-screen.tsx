import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { readingLabel, readingNote } from "./report-text";
import { styles } from "./consultation-styles";
import { OutputButton } from "./output-button";
import { DoctorOutput, PrintPrivacy } from "./doctor-output";
import {
  choices,
  disclaimer,
  makeConsultation,
  period,
  type Consultation,
  type Metric,
  type SleepRow,
} from "./model/consultation";

type Props = { readSleep: () => Promise<readonly SleepRow[]>; onHome: () => void };

function Field({
  label,
  value,
  spoken = value,
  stacked,
}: {
  label: string;
  value: string;
  spoken?: string | undefined;
  stacked: boolean;
}) {
  return (
    <View
      style={stacked ? styles.stackedField : styles.row}
      accessible
      accessibilityLabel={`${label}, ${spoken}`}
    >
      <Text style={styles.note}>{label}</Text>
      <Text selectable style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

function Summary({ count }: { count: number }) {
  return (
    <Text style={styles.summary} accessibilityLiveRegion="polite">
      {count === 0
        ? "Sommeil seul"
        : count === 1
          ? "Sommeil et 1 constante"
          : `Sommeil et ${count} constantes`}
    </Text>
  );
}

function Preview({ report }: { report: Consultation }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.2;
  return (
    <>
      <Summary count={report.series.length} />
      <Text style={styles.note}>{disclaimer}</Text>
      {report.series.length > 0 && <Text style={styles.note}>{readingNote}</Text>}
      {report.series.map(({ id, title, color, unit, count }) => (
        <View style={styles.group} key={id}>
          <Text accessibilityRole="header" style={[styles.heading, { color }]}>
            {title}
          </Text>
          <Text style={styles.note}>{unit}</Text>
          <Text style={styles.value}>
            {count} nuits sur {report.nights.length}
          </Text>
        </View>
      ))}
      {report.nights.map((night, index) => (
        <View key={night.date} style={styles.panel}>
          <Text style={styles.heading} accessibilityRole="header">
            Réveil du {Number(night.date.slice(-2))} décembre
          </Text>
          <Field stacked={stacked} label="Sommeil enregistré" value={night.sleep} />
          <Field stacked={stacked} label="Éveil cumulé" value={night.awake} />
          <Field stacked={stacked} label="Endormissement" value={night.onset} />
          <Field stacked={stacked} label="Réveil" value={night.wake} />
          {report.series.map(({ id, title, values, spoken, short }) => {
            const reading = values[index];
            return (
              <Field
                key={id}
                stacked={stacked}
                label={readingLabel(id, title)}
                spoken={spoken[index]}
                value={reading === "—" ? "Aucune mesure" : `${reading} ${short}`}
              />
            );
          })}
        </View>
      ))}
      <DoctorOutput report={report} />
    </>
  );
}

function LoadPreview({
  readSleep,
  selected,
}: {
  readSleep: Props["readSleep"];
  selected: ReadonlySet<Metric>;
}) {
  const [attempt, retry] = useState(0);
  const request = useMemo(() => ({ readSleep, selected, attempt }), [readSleep, selected, attempt]);
  const [result, setResult] = useState<{
    request: typeof request;
    report: Consultation | "empty" | "error";
  }>();
  useEffect(() => {
    let active = true;
    async function load() {
      const nights = await request.readSleep();
      if (active)
        setResult({
          request,
          report: nights.length === 0 ? "empty" : makeConsultation(nights, request.selected),
        });
    }
    load().catch(() => {
      if (active) setResult({ request, report: "error" });
    });
    return () => {
      active = false;
    };
  }, [request]);
  if (result?.request !== request)
    return (
      <Text style={styles.note} accessibilityLiveRegion="polite">
        Préparation du rapport…
      </Text>
    );
  if (typeof result.report === "string")
    return (
      <>
        <Text style={styles.note} accessibilityRole="alert">
          {result.report === "empty" ? "Aucune nuit pour cette période." : "Rapport indisponible."}
        </Text>
        <OutputButton title="Réessayer" onPress={() => retry((n) => n + 1)} />
      </>
    );
  return <Preview report={result.report} />;
}

export function ConsultationScreen({ readSleep, onHome }: Props) {
  const { top, left, right, bottom } = useSafeAreaInsets();
  const [review, setReview] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<Metric>>(new Set());
  function toggle(id: Metric) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }
  const heading = useRef<React.ComponentRef<typeof View>>(null);
  const focusPending = useRef(false);
  const reset = useCallback(() => {
    focusPending.current = false;
    setReview(false);
    setSelected(new Set());
  }, []);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window.addEventListener !== "function") return;
    // The back/forward cache can restore the entire preview without remounting this screen.
    function clearCachedReport(event: PageTransitionEvent) {
      if (event.persisted) reset();
    }
    window.addEventListener("pagehide", clearCachedReport);
    window.addEventListener("pageshow", clearCachedReport);
    return () => {
      window.removeEventListener("pagehide", clearCachedReport);
      window.removeEventListener("pageshow", clearCachedReport);
    };
  }, [reset]);
  function cancel() {
    reset();
    onHome();
  }
  function changeStep(preview: boolean) {
    focusPending.current = true;
    setReview(preview);
  }
  function focusHeading() {
    if (!focusPending.current || !heading.current) return;
    focusPending.current = false;
    if (typeof AccessibilityInfo.sendAccessibilityEvent === "function") {
      AccessibilityInfo.sendAccessibilityEvent(heading.current, "focus");
    } else {
      heading.current.focus();
    }
  }

  return (
    <View
      {...(Platform.OS === "web" && { lang: "fr" })}
      style={[styles.screen, { paddingTop: top }]}
    >
      <PrintPrivacy />
      <ScrollView
        key={review ? "preview" : "edit"}
        contentContainerStyle={[
          styles.page,
          { paddingLeft: left + 20, paddingRight: right + 20, paddingBottom: bottom + 24 },
        ]}
      >
        <View style={styles.row}>
          <Text style={styles.badge}>Données simulées</Text>
          <Pressable
            accessibilityRole="button"
            onPress={cancel}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <Text style={styles.linkText}>Annuler</Text>
          </Pressable>
        </View>
        <View style={styles.group}>
          <View
            ref={heading}
            onLayout={focusHeading}
            accessible
            accessibilityRole="header"
            tabIndex={-1}
          >
            <Text style={styles.title}>{review ? "Aperçu du rapport" : "Rapport médecin"}</Text>
          </View>
          <Text style={styles.label}>{period}</Text>
          <Text style={styles.note}>Dates de réveil · Heure de Paris</Text>
        </View>
        {review ? (
          <>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              onPress={() => changeStep(false)}
            >
              <Text style={styles.linkText}>Modifier la sélection</Text>
            </Pressable>
            <LoadPreview readSleep={readSleep} selected={selected} />
          </>
        ) : (
          <>
            <View style={styles.panel}>
              <View style={styles.row}>
                <Text accessibilityRole="header" style={styles.heading}>
                  Sommeil inclus · 7 nuits
                </Text>
                <View accessible={false} style={styles.moon} />
              </View>
              <Text style={styles.note}>
                Pour chaque nuit, le rapport indique les heures d’endormissement et de réveil, la
                durée de sommeil et l’éveil cumulé. Le journal est exclu.
              </Text>
            </View>
            <View style={styles.group}>
              <Text accessibilityRole="header" style={styles.heading}>
                Constantes facultatives
              </Text>
              <View style={styles.choices}>
                {choices.map(({ id, title, color }, index) => {
                  const checked = selected.has(id);
                  const label = readingLabel(id, title);
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="checkbox"
                      aria-checked={checked}
                      onKeyDown={(event) => {
                        // React Native Web handles Enter, but reserves Space for buttons.
                        if (Platform.OS !== "web" || event.nativeEvent.key !== " ") return;
                        event.preventDefault();
                        if (!event.nativeEvent.repeat) toggle(id);
                      }}
                      accessibilityLabel={label}
                      accessibilityState={{ checked }}
                      onPress={() => toggle(id)}
                      style={({ pressed }) => [
                        styles.option,
                        index > 0 && styles.separator,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.label, { flex: 1, color }]}>{label}</Text>
                      <View
                        style={[
                          styles.box,
                          checked && { backgroundColor: color, borderColor: color },
                        ]}
                      >
                        {checked && <View style={styles.check} />}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <Summary count={selected.size} />
            <OutputButton title="Voir l’aperçu" onPress={() => changeStep(true)} />
          </>
        )}
      </ScrollView>
    </View>
  );
}
