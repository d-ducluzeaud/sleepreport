export const phases = {
  light: { label: "Sommeil léger", short: "Léger", color: "#75caff", lane: 2 },
  deep: { label: "Sommeil profond", short: "Profond", color: "#8785ff", lane: 3 },
  rem: { label: "Sommeil paradoxal", short: "Paradoxal", color: "#dab1fd", lane: 1 },
  awake: { label: "Éveil", short: "Éveil", color: "#ffb478", lane: 0 },
};

type Phase = keyof typeof phases;

type Period = {
  phase: Phase;
  range: string;
  duration: string;
  /** Positive relative width on the time axis. */
  weight: number;
};

/** Prepared display values for one complete, simulated night. */
export type Night = {
  title: string;
  date: string;
  hours: string;
  minutes: string;
  start: string;
  end: string;
  onset: string;
  wake: string;
  observed: string;
  phases: Record<Phase, string>;
  /** Interior labels with fractional positions between the endpoints. */
  ticks: readonly { label: string; position: number }[];
  periods: readonly [Period, ...Period[]];
};
