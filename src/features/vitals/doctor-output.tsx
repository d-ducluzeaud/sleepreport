import { useRef, useState } from "react";
import { Share, Text, View } from "react-native";
import { consultationPdf } from "@/shared/platform/consultation-pdf";
import type { Consultation } from "./model/consultation";
import { reportPdf } from "./report-pdf";
import { reportText } from "./report-text";
import { OutputButton } from "./output-button";

export function DoctorOutput({ report }: { report: Consultation }) {
  const [status, setStatus] = useState<"ready" | "pending" | "failed">("ready");
  const pending = useRef(false);
  const pdf = consultationPdf;

  async function share(send: () => Promise<unknown>) {
    // A second press can arrive before React disables the buttons.
    if (pending.current) return;
    pending.current = true;
    setStatus("pending");
    try {
      await send();
      setStatus("ready");
    } finally {
      pending.current = false;
    }
  }

  function onShare(send: () => Promise<unknown>) {
    return () => {
      share(send).catch(() => setStatus("failed"));
    };
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: "#c3cae0", fontSize: 14 }}>
        Vérifiez le destinataire dans le menu de partage. Une copie peut être conservée hors de
        l’application.
      </Text>
      {pdf && (
        <OutputButton
          title="Partager le PDF"
          disabled={status === "pending"}
          onPress={onShare(() => pdf.share(JSON.stringify(reportPdf(report))))}
        />
      )}
      <OutputButton
        title="Partager le texte"
        disabled={status === "pending"}
        onPress={onShare(() => Share.share({ message: reportText(report) }))}
      />
      {status === "failed" && (
        <Text accessibilityRole="alert" style={{ color: "#ffb2a1" }}>
          Partage indisponible. Réessayez.
        </Text>
      )}
    </View>
  );
}

// Native sharing does not have a browser print surface.
export function PrintPrivacy() {
  return null;
}
