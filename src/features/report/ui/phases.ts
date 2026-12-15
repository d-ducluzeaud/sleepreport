export const phases = {
  light: { label: "Sommeil léger", short: "Léger", color: "#75caff", lane: 2 },
  deep: { label: "Sommeil profond", short: "Profond", color: "#8785ff", lane: 3 },
  rem: { label: "Sommeil paradoxal", short: "Paradoxal", color: "#dab1fd", lane: 1 },
  awake: { label: "Éveil", short: "Éveil", color: "#ffb478", lane: 0 },
};

export const periodStyles = {
  ...phases,
  unknown: { label: "Phase inconnue", short: "Inconnue", color: "#c4cce1" },
  missing: { label: "Sans données", short: "Lacune", color: "#c4cce1" },
};
