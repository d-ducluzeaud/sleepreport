import { useRouter } from "expo-router";
import type { Period } from "@/domain/consultation";
import { minuitYear } from "@/composition/minuit-year";
import { readConsultationSleep } from "@/features/report";
import { ConsultationScreen } from "@/features/vitals";

const readSleep = (period: Period) => readConsultationSleep(minuitYear, period);

export default function ConsultationRoute() {
  const router = useRouter();
  return <ConsultationScreen readSleep={readSleep} onHome={() => router.dismissTo("/")} />;
}
