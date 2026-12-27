import { useState } from "react";
import { Share, Text, View } from "react-native";
import type { Consultation } from "./model/consultation";
import { reportText } from "./report-text";
import { OutputButton } from "./output-button";

export function DoctorOutput({ report }: { report: Consultation }) {
  const [status, setStatus] = useState<"ready" | "pending" | "failed">("ready");
  async function share() {
    setStatus("pending");
    await Share.share({ message: reportText(report) });
    setStatus("ready");
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: "#c3cae0", fontSize: 14 }}>
        Vérifiez le destinataire dans le menu de partage. Une copie peut être conservée hors de
        l’application.
      </Text>
      <OutputButton
        title="Partager le texte"
        disabled={status === "pending"}
        onPress={() => {
          share().catch(() => setStatus("failed"));
        }}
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
