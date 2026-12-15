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
