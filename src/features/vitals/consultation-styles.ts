import { StyleSheet } from "react-native";

const ink = "#f7f8ff";
const soft = "#c3cae0";
const accent = "#c6d3ff";
const panel = "#18223c";
const midnight = "#0a1021";

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: midnight },
  page: { width: "100%", maxWidth: 520, alignSelf: "center", paddingTop: 8, gap: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    columnGap: 12,
    rowGap: 4,
  },
  stackedField: { flexDirection: "column", gap: 4 },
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
  },
  link: { minHeight: 44, maxWidth: "100%", justifyContent: "center", borderRadius: 10 },
  linkText: { color: accent, fontWeight: "600", fontSize: 16 },
  group: { gap: 8 },
  title: { fontSize: 28, fontWeight: "700", letterSpacing: -0.6, color: ink },
  heading: { maxWidth: "100%", fontSize: 18, fontWeight: "700", color: ink },
  label: { fontSize: 16, fontWeight: "600", color: ink },
  note: { maxWidth: "100%", fontSize: 15, color: soft },
  value: {
    maxWidth: "100%",
    fontSize: 15,
    fontWeight: "600",
    color: ink,
    fontVariant: ["tabular-nums"],
  },
  summary: { fontSize: 16, fontWeight: "600", color: accent, textAlign: "center" },
  panel: {
    gap: 8,
    padding: 16,
    backgroundColor: panel,
    borderCurve: "continuous",
    borderRadius: 20,
  },
  moon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#fff1dc",
    backgroundImage: "linear-gradient(145deg, #fff8df 10%, #f5e1d8 55%, #a6a6d6 100%)",
    boxShadow: "0 0 18px rgba(205, 198, 255, 0.32)",
  },
  choices: {
    borderRadius: 20,
    borderCurve: "continuous",
    backgroundColor: panel,
    paddingHorizontal: 12,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 4,
    minHeight: 52,
  },
  separator: { borderTopWidth: 1, borderTopColor: "#303961" },
  box: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#9aabcf",
  },
  check: {
    height: 12,
    width: 7,
    borderColor: midnight,
    borderRightWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ translateY: -1 }, { rotate: "45deg" }],
  },
  pressed: { opacity: 0.68 },
});
