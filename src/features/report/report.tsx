import { useEffect, useMemo, useState } from "react";
import { summarizeNight, type Observation } from "./model/night";
import { presentNight, type NightWindow } from "./ui/night";
import { ReportScreen } from "./ui/report-screen";

export type NightSource = {
  readonly window: NightWindow;
  readonly read: (window: NightWindow) => Promise<readonly Observation[]>;
};

type Load = {
  request: { source: NightSource; attempt: number };
  result: ReturnType<typeof presentNight> | { status: "error" };
};

export function Report({ source }: { source: NightSource }) {
  const [load, setLoad] = useState<Load>();
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(() => ({ source, attempt }), [source, attempt]);
  useEffect(() => {
    const { source } = request;
    let active = true;
    async function read() {
      const samples = await source.read(source.window);
      if (active) {
        const night = summarizeNight(source.window, samples);
        setLoad({ request, result: presentNight(source.window, night) });
      }
    }
    read().catch(() => {
      if (active) setLoad({ request, result: { status: "error" } });
    });
    return () => {
      active = false;
    };
  }, [request]);

  function retry() {
    setAttempt((n) => n + 1);
  }
  const state = load?.request === request ? load.result : { status: "loading" as const };
  return <ReportScreen state={state.status === "error" ? { ...state, onRetry: retry } : state} />;
}
