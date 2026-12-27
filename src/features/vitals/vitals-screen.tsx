import { useSyncExternalStore } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { choices, period, weeklyReadings } from "./model/consultation";
import { OutputButton } from "./output-button";
import { RateChart } from "./rate-chart";

const emptySubscribe = () => () => {};

export function VitalsScreen({ onHome, onReport }: { onHome: () => void; onReport?: () => void }) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // Keep the server's stacked markup during hydration. Native renders use dimensions immediately.
  const hasViewport = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  // Reserve 40 pt per value after the page and panel insets.
  const stacked = !hasViewport || (Math.min(width, 520) - left - right - 72) / fontScale < 7 * 40;
  return (
    <View style={{ flex: 1, backgroundColor: "#0a1021", paddingTop: top }}>
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingLeft: left + 20, paddingRight: right + 20, paddingBottom: bottom + 24 },
        ]}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retour à l’accueil"
            onPress={onHome}
            style={({ pressed }) => [styles.home, pressed && { opacity: 0.6 }]}
          >
            <View style={styles.arrow} />
          </Pressable>
          <Text accessibilityRole="header" style={styles.title}>
            Constantes
          </Text>
          <Text style={styles.badge}>Données simulées</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ gap: 5, flex: 1 }}>
            <Text selectable style={styles.range}>
              {period}
            </Text>
            <Text style={styles.caption}>Nuits classées par date de réveil</Text>
            {!stacked && <Text style={styles.caption}>Un tiret indique une mesure absente.</Text>}
          </View>
          {!stacked && <View accessible={false} style={styles.moon} />}
        </View>
        {onReport && <OutputButton title="Préparer le rapport médecin" onPress={onReport} />}
        {choices.map(({ id }) => (
          <RateChart key={id} stacked={stacked} metric={id} readings={weeklyReadings[id]} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: 520, alignSelf: "center", paddingTop: 10, gap: 20 },
  header: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10 },
  moon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#fff1dc",
    backgroundImage: "linear-gradient(145deg, #fff8df 10%, #f5e1d8 55%, #a6a6d6 100%)",
    boxShadow: "0 0 24px rgba(205, 198, 255, 0.32)",
  },
  home: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#ffffff10",
  },
  arrow: {
    width: 10,
    height: 10,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: "white",
    transform: [{ rotate: "-135deg" }],
  },
  title: { maxWidth: "100%", color: "#f7f8ff", fontSize: 20, fontWeight: "700" },
  range: { color: "#f7f8ff", fontSize: 23, fontWeight: "700", letterSpacing: -0.5 },
  caption: { color: "#c3cae0", fontSize: 15 },
  badge: {
    maxWidth: "100%",
    color: "#ebecff",
    backgroundColor: "#303961",
    borderRadius: 18,
    overflow: "hidden",
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginLeft: "auto",
  },
});
