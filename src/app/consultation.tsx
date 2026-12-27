import { useRouter } from "expo-router";
import { minuitYear } from "@/composition/minuit-year";
import { readConsultationSleep } from "@/features/report";
import { ConsultationScreen } from "@/features/vitals";

const readSleep = () => readConsultationSleep(minuitYear);

export default function ConsultationRoute() {
  const router = useRouter();
  return <ConsultationScreen readSleep={readSleep} onHome={() => router.dismissTo("/")} />;
}
