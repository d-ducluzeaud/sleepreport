import { useRouter } from "expo-router";
import { minuit } from "@/composition/minuit";
import { minuitYear } from "@/composition/minuit-year";
import { consultationPeriod } from "@/features/vitals";
import { Report } from "@/features/report";

export default function HomeRoute() {
  const router = useRouter();
  return (
    <Report
      source={minuit}
      year={minuitYear}
      links={[
        {
          title: "Rapport médecin",
          date: consultationPeriod,
          onPress: () => router.push("/consultation"),
        },
        {
          title: "Constantes",
          date: consultationPeriod,
          onPress: () => router.push("/constantes"),
        },
        {
          title: "Journal du matin",
          date: "Réveil du 13 décembre 2026",
          onPress: () => router.push("/journal"),
        },
      ]}
    />
  );
}
