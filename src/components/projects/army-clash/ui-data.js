// UI-side vocabulary for Army Clash: labels, presets and the paints of the
// interface. Domain type names follow CONTEXT.md.

// The site's palette. Text pairs keep at least 4.5:1: ink, cobalt, tomato and
// muted on paper or cream, ink on marigold, paper on cobalt or tomato.
export const PAINT = {
  paper: "#fff8ea",
  cream: "#ffeccb",
  ink: "#1b2150",
  muted: "#4d5279",
  marigold: "#f7a413",
  line: "rgba(27,33,80,0.16)",
};

// Deep enough to be read as text; the soldiers themselves wear ARMY_PALETTES.
export const ARMY_COLORS = { A: "#1f45c9", B: "#c42f16" };

export const PLATE = {
  background: PAINT.paper,
  borderRadius: 18,
  boxShadow: "0 3px 0 rgba(27,33,80,0.22), 0 14px 30px -14px rgba(27,33,80,0.45)",
};

export const UNIT_ORDER = ["swordsman", "spearman", "archer", "cavalry"];

export const UNIT_META = {
  swordsman: { label: "Swordsman", glyph: "SW", sub: "line infantry · even vs spears" },
  spearman: { label: "Spearman", glyph: "SP", sub: "pike wall · hard-counters cavalry" },
  archer: { label: "Foot Archer", glyph: "AR", sub: "ranged volleys · folds in melee" },
  cavalry: { label: "Cavalry", glyph: "CV", sub: "shock flanks · overruns SW & AR" },
};

export const BALANCED = { swordsman: 60, spearman: 50, archer: 45, cavalry: 25 };
export const EMPTY = { swordsman: 0, spearman: 0, archer: 0, cavalry: 0 };

export const PRESETS = [
  ["BALANCED", BALANCED],
  ["PIKE WALL", { swordsman: 20, spearman: 120, archer: 40, cavalry: 0 }],
  ["CAV RUSH", { swordsman: 0, spearman: 0, archer: 30, cavalry: 130 }],
  ["ARCHERS", { swordsman: 30, spearman: 30, archer: 120, cavalry: 0 }],
  ["CLEAR", EMPTY],
];

export const UNIT_CAP = 300;

// Half the width of the fighting area; the simulation clamps units inside it.
export const FIELD = 58;

export const totalUnits = (cfg) => UNIT_ORDER.reduce((sum, t) => sum + cfg[t], 0);

export const cfgToUnits = (cfg) =>
  UNIT_ORDER.map((type) => ({ type, count: cfg[type] })).filter((u) => u.count > 0);

export const unitsToCfg = (units) => {
  const cfg = { ...EMPTY };
  for (const u of units) cfg[u.type] = (cfg[u.type] || 0) + u.count;
  return cfg;
};

export const formatClock = (t) => {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
};

export const vetCore = (cfg) =>
  `SW ${cfg.swordsman} · SP ${cfg.spearman} · AR ${cfg.archer} · CV ${cfg.cavalry}`;

export const newSeed = () => ((Math.random() * 90000) | 0) + 1000;
