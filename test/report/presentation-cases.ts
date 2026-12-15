export const tickCases = [
  { minutes: 150, expected: [] },
  {
    minutes: 225,
    expected: [
      { label: "03:00", position: 120 / 225 },
      { label: "04:00", position: 0.8 },
    ],
  },
] as const;

export const sleepCases = [
  [0, "0 h 00", "0 minute"],
  [1, "< 1 min", "Moins d’une minute"],
  [59_999, "< 1 min", "Moins d’une minute"],
  [60_000, "0 h 01", "1 minute"],
  [119_999, "0 h 01", "1 minute"],
  [120_000, "0 h 02", "2 minutes"],
  [3_600_000, "1 h 00", "1 heure"],
  [3_660_000, "1 h 01", "1 heure 1 minute"],
  [7_200_000, "2 h 00", "2 heures"],
  [7_320_000, "2 h 02", "2 heures 2 minutes"],
] as const;
