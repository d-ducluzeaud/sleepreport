import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RateChart } from "./rate-chart";

export function VitalsScreen({ onHome }: { onHome: () => void }) {
  const { top, bottom, left, right } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  // Reserve 40 pt per value after the page and panel insets.
  const stacked = (Math.min(width, 520) - left - right - 72) / fontScale < 7 * 40;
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
              Du 7 au 13 décembre 2026
            </Text>
            <Text style={styles.caption}>Nuits classées par date de réveil</Text>
          </View>
          {!stacked && <View accessible={false} style={styles.moon} />}
        </View>
        <RateChart
          stacked={stacked}
          metric="heartBpm"
          readings={{ 7: 58, 8: 55, 9: null, 10: 61, 11: 63, 12: 56, 13: 59 }}
        />
        <RateChart
          stacked={stacked}
          metric="breathsPerMinute"
          readings={{ 7: 16, 8: 15, 9: 14.5, 10: 17, 11: null, 12: 13, 13: 15 }}
        />
        {!stacked && <Text style={styles.caption}>Un tiret indique une mesure absente.</Text>}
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
  title: { color: "#f7f8ff", fontSize: 20, fontWeight: "700" },
  range: { color: "#f7f8ff", fontSize: 23, fontWeight: "700", letterSpacing: -0.5 },
  caption: { color: "#c3cae0", fontSize: 15 },
  badge: {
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
