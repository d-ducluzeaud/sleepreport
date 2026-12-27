import { Pressable, Text } from "react-native";

export function OutputButton({
  title,
  onPress,
  disabled = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        justifyContent: "center",
        padding: 14,
        opacity: pressed || disabled ? 0.68 : 1,
        borderRadius: 18,
        backgroundColor: "#c6d3ff",
      })}
    >
      <Text style={{ fontWeight: "700", textAlign: "center", fontSize: 16, color: "#0a1021" }}>
        {title}
      </Text>
    </Pressable>
  );
}
