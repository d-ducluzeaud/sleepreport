import { useState } from "react";
import { disclaimer, period, type Consultation } from "./model/consultation";
import { readingLabel, readingNote, reportText } from "./report-text";
import { OutputButton } from "./output-button";

const paper = `
#minuit-paper {display:none}
@media print {
 @page {size:A4; margin:15mm}
 html, body {display:block!important;overflow:visible!important;height:auto!important;background:white!important}
 body *:has(#minuit-paper) {display:contents!important}
 body *:has(#minuit-paper)>:not(:has(#minuit-paper)):not(#minuit-paper) {display:none!important}
 #minuit-paper {display:block!important;color:#18233b;font:10pt/1.35 -apple-system,Arial,sans-serif;font-variant-numeric:tabular-nums;print-color-adjust:exact}
 #minuit-paper h1 {font-size:23pt;margin:6pt 0}
 #minuit-paper b {color:#31569a}
 #minuit-paper p {margin:4pt 0}
 #minuit-paper table {width:100%;border-collapse:collapse;font:inherit;margin:12pt 0}
 #minuit-paper th,#minuit-paper td {text-align:right;padding:5pt 3pt;border-bottom:1px solid #d5deeb}
 #minuit-paper th:first-child {text-align:left}
 #minuit-paper thead {color:#31569a}
 #minuit-paper tbody tr:nth-child(odd) {background:#f1f5fb}
 #minuit-paper caption {font-size:14pt;font-weight:bold;text-align:left;margin-bottom:3pt}
 #minuit-paper footer {margin-top:16pt;padding-top:8pt;border-top:2px solid #314c8b}
}`;

function Paper({ report: { nights, series } }: { report: Consultation }) {
  return (
    <article id="minuit-paper" lang="fr">
      <b>SLEEPREPORT　/　MINUIT　　 ·　　 DONNÉES SIMULÉES</b>
      <h1>Rapport de sommeil</h1>
      <p>{period} · Dates de réveil · Heure de Paris</p>
      <table>
        <caption>Sommeil</caption>
        <thead>
          <tr>
            {["Date de réveil", "Endormissement", "Réveil", "Sommeil", "Éveil cumulé"].map(
              (label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {nights.map((n) => (
            <tr key={n.date}>
              <th scope="row">{Number(n.date.slice(-2))} déc.</th>
              <td>{n.onset}</td>
              <td>{n.wake}</td>
              <td>{n.sleep}</td>
              <td>{n.awake}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {series.length > 0 && (
        <>
          <table>
            <caption>Constantes nocturnes</caption>
            <thead>
              <tr>
                <th scope="col">Mesure</th>
                {nights.map((n) => (
                  <th scope="col" key={n.date}>
                    {Number(n.date.slice(-2))} déc.
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{readingLabel(s.id, s.title)}</th>
                  {nights.map(({ date }, i) => (
                    <td key={date}>{s.values[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>{readingNote}</p>
          <p>
            <b>—</b> Aucune mesure pour cette nuit.
          </p>
          {series.map((s) => (
            <p key={s.id}>
              <b>
                {s.title} ({s.short})
              </b>{" "}
              · {s.count}/{nights.length} nuits · {s.unit}
            </p>
          ))}
        </>
      )}
      <footer>{disclaimer}</footer>
    </article>
  );
}

function download(report: Consultation) {
  const file = new Blob([reportText(report)], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(file);
  try {
    const link = document.createElement("a");
    link.download = "Minuit.txt";
    link.href = url;
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// The more specific :has(#minuit-paper) rule reveals the report only while previewing it.
export function PrintPrivacy() {
  return <style>{"@media print {body>div {display:none!important}}"}</style>;
}

export function DoctorOutput({ report }: { report: Consultation }) {
  const [error, setError] = useState<string>();
  function output(format: "print" | "text") {
    try {
      if (format === "print") {
        if (
          typeof window.print !== "function" ||
          !window.CSS?.supports?.("selector(:has(#minuit-paper))")
        ) {
          setError(
            "Ce navigateur ne permet pas d’imprimer le rapport. Utilisez « Télécharger le texte » pour obtenir un fichier TXT.",
          );
          return;
        }
        window.print();
      } else {
        download(report);
      }
      setError(undefined);
    } catch {
      setError("Export indisponible. Réessayez.");
    }
  }
  return (
    <>
      <style>{paper}</style>
      <Paper report={report} />
      <p style={{ color: "#c3cae0", fontSize: 14, margin: 0 }}>
        Une copie peut être conservée hors de l’application. Vérifiez l’emplacement et le
        destinataire.
      </p>
      <OutputButton title="Imprimer ou enregistrer en PDF" onPress={() => output("print")} />
      <OutputButton title="Télécharger le texte" onPress={() => output("text")} />
      {error && (
        <p role="alert" style={{ color: "#ffb2a1" }}>
          {error}
        </p>
      )}
    </>
  );
}
