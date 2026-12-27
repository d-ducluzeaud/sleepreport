import { useState } from "react";
import { History, useReportLoad } from "./history";
import type { NightSource, Year } from "./history-data";
import { summarizeNight } from "./model/night";
import { presentNight } from "./ui/night";
import { type NightLink, ReportScreen } from "./ui/report-screen";

export type { NightSource };

async function readNight(source: NightSource) {
  const { window } = source;
  const samples = await source.read(window);
  return presentNight(window, summarizeNight(window, samples));
}

export function Report({
  source,
  year,
  links,
}: {
  source: NightSource;
  year?: Year;
  links?: readonly NightLink[];
}) {
  const [history, setHistory] = useState(false);
  const { result, retry } = useReportLoad(source, readNight);
  if (history && year) return <History year={year} onClose={() => setHistory(false)} />;
  return (
    <ReportScreen
      links={links}
      trends={year && { open: () => setHistory(true) }}
      state={
        result === "error"
          ? { status: result, onRetry: retry }
          : result === "loading"
            ? { status: result }
            : result
      }
    />
  );
}
