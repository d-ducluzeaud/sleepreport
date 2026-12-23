import { useRouter } from "expo-router";
import { VitalsScreen } from "@/features/vitals";

export default function VitalsRoute() {
  const router = useRouter();
  return <VitalsScreen onHome={() => router.dismissTo("/")} />;
}
