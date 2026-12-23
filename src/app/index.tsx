import { minuit } from "@/composition/minuit";
import { minuitYear } from "@/composition/minuit-year";
import { Report } from "@/features/report";

export default function HomeRoute() {
  return <Report source={minuit} year={minuitYear} />;
}
