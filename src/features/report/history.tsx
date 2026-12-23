import { useEffect, useMemo, useState } from "react";
import { readHistory, type Year } from "./history-data";
import { HistoryScreen } from "./ui/history-screen";

// A return to the same source is a new request. Only the current request
// can publish readings, including after a retry or a change of source.
export function useReportLoad<Source, Result>(
  source: Source,
  read: (source: Source) => Promise<Result>,
) {
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(() => ({ source, read, attempt }), [source, read, attempt]);
  const [load, setLoad] = useState<{ request: typeof request; result: Result | "error" }>();
  useEffect(() => {
    let active = true;
    request
      .read(request.source)
      .then((result) => {
        if (active) setLoad({ request, result });
      })
      .catch(() => {
        if (active) setLoad({ request, result: "error" });
      });
    return () => {
      active = false;
    };
  }, [request]);
  return {
    result: load?.request === request ? load.result : "loading",
    retry: () => setAttempt((n) => n + 1),
  } as const;
}

export function History({ year, onClose }: { year: Year; onClose: () => void }) {
  const { result, retry } = useReportLoad(year, readHistory);
  return <HistoryScreen data={result} onClose={onClose} onRetry={retry} />;
}
