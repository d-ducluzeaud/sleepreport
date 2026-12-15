import { minuit } from "@/composition/minuit";
import { Report } from "@/features/report";

export default function HomeRoute() {
  return <Report source={minuit} />;
}
