import { useRouter } from "expo-router";
import { VitalsScreen } from "@/features/vitals";

export default function VitalsRoute() {
  const router = useRouter();
  return (
    <VitalsScreen
      onReport={() => router.replace("/consultation")}
      onHome={() => router.dismissTo("/")}
    />
  );
}
