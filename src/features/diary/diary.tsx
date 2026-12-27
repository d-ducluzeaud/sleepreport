import { useCallback, useEffect, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const questions = [
  { label: "Fatigue au réveil", options: ["Aucune", "Légère", "Forte"] },
  { label: "Sommeil réparateur", options: ["Non", "Un peu", "Oui"] },
  { label: "Somnolence hier en journée", options: ["Aucune", "Légère", "Forte"] },
  { label: "Élément marquant cette nuit", options: ["Aucun", "Bruit", "Stress"] },
] as const;

type Answers = Partial<Record<(typeof questions)[number]["label"], string | undefined>>;

export function Diary({ onHome }: { onHome: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [review, setReview] = useState(false);
  const { fontScale } = useWindowDimensions();
  const clearAnswers = useCallback(() => {
    setAnswers({});
    setReview(false);
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window.addEventListener !== "function") return;
    // The back/forward cache can restore the journal without remounting it.
    function clearCachedDiary(event: PageTransitionEvent) {
      if (event.persisted) clearAnswers();
    }
    window.addEventListener("pagehide", clearCachedDiary);
    window.addEventListener("pageshow", clearCachedDiary);
    return () => {
      window.removeEventListener("pagehide", clearCachedDiary);
      window.removeEventListener("pageshow", clearCachedDiary);
    };
  }, [clearAnswers]);

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView key={review ? "review" : "edit"} contentContainerStyle={styles.content}>
        <View style={styles.navigation}>
          <Text style={styles.source}>Données simulées</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onHome}
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
          >
            <Text style={styles.linkText}>Accueil</Text>
          </Pressable>
        </View>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>
            {review ? "Mes réponses" : "Journal du matin"}
          </Text>
          <Text style={styles.date}>Nuit du 12 au 13 décembre 2026</Text>
        </View>
        <Text style={styles.note}>
          {review
            ? "Les réponses disparaissent en quittant le journal."
            : "Tout est facultatif. Les réponses disparaissent en quittant le journal."}
        </Text>
        {questions.map(({ label, options }) => {
          const answer = answers[label];
          const value = answer ?? "Sans réponse";
          return review ? (
            <View
              key={label}
              accessible
              accessibilityLabel={label + ", " + value}
              style={styles.row}
            >
              <Text style={styles.label}>{label}</Text>
              <Text style={answer ? styles.date : styles.note}>{value}</Text>
            </View>
          ) : (
            <View key={label} style={styles.row}>
              <Text accessibilityRole="header" style={styles.label}>
                {label}
              </Text>
              <View style={styles.options}>
                {options.map((option) => {
                  const selected = answer === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityLabel={label + ", " + option}
                      accessibilityState={{ selected }}
                      aria-pressed={selected}
                      accessibilityHint={selected ? "Retire cette réponse" : undefined}
                      style={({ pressed }) => [
                        styles.choice,
                        { flexBasis: 96 * fontScale },
                        selected && styles.active,
                        pressed && styles.pressed,
                      ]}
                      onPress={() =>
                        setAnswers((current) => ({
                          ...current,
                          [label]: selected ? undefined : option,
                        }))
                      }
                    >
                      <Text style={[styles.choiceText, selected && styles.dark]}>
                        {selected ? "✓ " : ""}
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          onPress={() => setReview(!review)}
        >
          <Text style={[styles.label, styles.dark]}>
            {review ? "Modifier mes réponses" : "Relire mes réponses"}
          </Text>
        </Pressable>
        {review && Object.values(answers).some(Boolean) && (
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            onPress={clearAnswers}
          >
            <Text style={styles.clear}>Tout effacer</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#0a1021",
    backgroundImage: "linear-gradient(to bottom, #202e56 0%, #0a1021 38%)",
  },
  content: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 520,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  navigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
  },
  source: { fontSize: 14, fontWeight: "600", color: "#c9d6ff" },
  link: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 8,
  },
  linkText: { color: "#d4e0ff", fontSize: 17, fontWeight: "600" },
  heading: { gap: 4, paddingVertical: 10 },
  title: { fontSize: 32, fontWeight: "700", color: "#f7f8ff" },
  date: { fontSize: 17, fontWeight: "500", color: "#c9d6ff" },
  note: { fontSize: 15, color: "#c4cce1", paddingBottom: 4 },
  row: {
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#ffffff26",
  },
  label: { fontSize: 17, fontWeight: "600", color: "#f7f8ff" },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 46,
    justifyContent: "center",
    padding: 6,
    backgroundColor: "#202e4d",
    borderCurve: "continuous",
    borderRadius: 14,
  },
  choiceText: { fontSize: 16, fontWeight: "500", textAlign: "center", color: "#ebecff" },
  active: { backgroundColor: "#c9d6ff" },
  dark: { color: "#0b1532", textAlign: "center" },
  action: {
    marginTop: 18,
    minHeight: 54,
    padding: 12,
    justifyContent: "center",
    borderRadius: 28,
    backgroundColor: "#c9d6ff",
  },
  clear: { fontSize: 17, fontWeight: "600", color: "#ffb4ba", textAlign: "center" },
  pressed: { opacity: 0.72 },
});
