import { useRouter } from "expo-router";
import { Diary } from "@/features/diary";

export default function JournalRoute() {
  const router = useRouter();
  return <Diary onHome={() => router.dismissTo("/")} />;
}
