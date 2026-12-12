import { StyleSheet, Text, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export function HomeScreen() {
  const dark = useColorScheme() === "dark";

  return (
    <SafeAreaView style={[styles.screen, dark ? styles.darkScreen : styles.lightScreen]}>
      <Text
        accessibilityRole="header"
        style={[styles.title, dark ? styles.darkText : styles.lightText]}
      >
        SleepReport
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  lightScreen: { backgroundColor: "#f5f7fb" },
  darkScreen: { backgroundColor: "#111827" },
  title: { fontSize: 32, fontWeight: "700" },
  lightText: { color: "#152239" },
  darkText: { color: "#f3f6ff" },
});
