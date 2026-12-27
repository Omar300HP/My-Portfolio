// Where the print sits on the paper, shared by the point sampler (worker) and the paper texture.
// u runs 0..1 across, v runs 0..1 from the top edge down.
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function receiptRows() {
  const r = rng(71);
  const rows = [];
  rows.push({ v: 0.2, h: 0.017, words: [[0.24, 0.52]], strong: true });
  rows.push({ v: 0.226, h: 0.006, words: [[0.33, 0.12], [0.47, 0.2]] });
  let v = 0.268;
  for (let i = 0; i < 11; i++) {
    const words = [];
    let x = 0.1;
    const n = 1 + Math.floor(r() * 2.6);
    for (let k = 0; k < n; k++) {
      const w = 0.09 + r() * 0.13;
      if (x + w > 0.62) break;
      words.push([x, w]);
      x += w + 0.03;
    }
    const a = 0.09 + Math.floor(r() * 3) * 0.022;
    words.push([0.9 - a, a]);
    rows.push({ v, h: 0.0085, words });
    v += 0.0315;
  }
  rows.push({ v: v + 0.002, h: 0.002, words: [[0.1, 0.8]], rule: true });
  rows.push({ v: v + 0.034, h: 0.015, words: [[0.1, 0.2], [0.68, 0.22]], strong: true });
  return rows;
}

// Handwriting: a wandering loop along the row. Returns [u, v] for t in 0..1.
export function scribble(x, w, v, h, t, seed) {
  const loops = Math.max(2, Math.round(w / 0.026));
  const a = t * loops * Math.PI * 2;
  const tall = 0.6 + 0.4 * Math.sin(seed * 3.1 + Math.floor(t * loops) * 2.3);
  return [
    x + w * t + 0.008 * Math.sin(a + 1.2),
    v + h * 0.9 * tall * Math.cos(a) + 0.004 * Math.sin(seed * 5.7 + t * 4) + (x - 0.4) * 0.006 * Math.sin(seed),
  ];
}
