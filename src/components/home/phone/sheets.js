// Every picture sequence the phone chapters use: how many frames, how many sit side by side in its sheet,
// and how big one is in px. `skip` leaves out the first frames: loose dust, which costs most to compress.
export const STILL = 900; // the picture it rests on, px

const still = { count: 1, cols: 1, cell: STILL };
const run = { count: 12, cols: 4, cell: 420, skip: 4 };

export const SHEETS = {
  tooth: { count: 24, cols: 6, cell: 520 },
  viewer: run,
  jaw: run,
  margin: still,
  "army-clash": run,
  hudur: run,
  "receipt-digitizer": run,
  "case-cloud": run,
  wodooh: run,
  "quran-competition": run,
  "toybox-smash": run,
  machine: { count: 16, cols: 4, cell: 480 },
  "layer-interface": still,
  "layer-3d": still,
  "layer-ai": still,
  "layer-api": still,
  "layer-data": still,
};
