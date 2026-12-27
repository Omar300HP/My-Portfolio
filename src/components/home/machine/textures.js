// Canvas textures: brushed metal, circuit board, chip lid, contact shadow, live screen.
import * as THREE from "three";
import { PAINT } from "./palette";

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

// Small deterministic random, so the board looks the same on every visit.
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function brushedTexture() {
  const [c, g] = canvas(512, 512);
  const rnd = random(7);
  g.fillStyle = "#b4b4b4";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const v = Math.floor(110 + rnd() * 145);
    g.fillStyle = `rgba(${v},${v},${v},${0.1 + rnd() * 0.22})`;
    const w = 90 + rnd() * 420;
    const x = rnd() * 512;
    const y = Math.floor(rnd() * 512);
    g.fillRect(x, y, w, 1);
    g.fillRect(x - 512, y, w, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}


// Board artwork plus a data map for the shader:
// red = position along the trace, green = phase of the trace, blue = copper mask.
export function boardTextures(w, d, packageHalf) {
  const px = 620;
  const W = Math.round(w * px);
  const H = Math.round(d * px);
  const [art, g] = canvas(W, H);
  const [data, m] = canvas(W, H);
  const rnd = random(21);
  g.fillStyle = "#18205c";
  g.fillRect(0, 0, W, H);
  m.fillStyle = "#000";
  m.fillRect(0, 0, W, H);
  g.lineCap = m.lineCap = "round";
  g.lineJoin = m.lineJoin = "round";

  // Faint ground pour
  g.fillStyle = "#20296c";
  for (let y = 10; y < H; y += 20) for (let x = 10 + ((y / 20) % 2) * 10; x < W; x += 20) g.fillRect(x, y, 5, 5);

  const trace = (points, width, phase) => {
    const lengths = [0];
    for (let i = 1; i < points.length; i++)
      lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const total = lengths[lengths.length - 1];
    g.strokeStyle = "#b9853c";
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    m.lineWidth = width + 1;
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const grad = m.createLinearGradient(x0, y0, x1, y1);
      const c = (l) => `rgb(${Math.round((l / total) * 255)},${Math.round(phase * 255)},255)`;
      grad.addColorStop(0, c(lengths[i - 1]));
      grad.addColorStop(1, c(lengths[i]));
      m.strokeStyle = grad;
      m.beginPath();
      m.moveTo(x0, y0);
      m.lineTo(x1, y1);
      m.stroke();
    }
    const [ex, ey] = points[points.length - 1];
    for (const [ctx, fill] of [
      [g, "#e0ab5c"],
      [m, `rgb(255,${Math.round(phase * 255)},255)`],
    ]) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(ex, ey, width * 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
    g.fillStyle = "#18205c";
    g.beginPath();
    g.arc(ex, ey, width * 0.55, 0, Math.PI * 2);
    g.fill();
  };

  const cx = W / 2;
  const cy = H / 2;
  const a = packageHalf * px;
  const fan = (count, reach, spread, place) => {
    for (let i = 0; i < count; i++) {
      const u = (i / (count - 1)) * 2 - 1;
      const from = u * a * 0.9;
      const to = u * spread;
      const lead = 14 + (1 - Math.abs(u)) * (reach - a - Math.abs(to - from) - 60) * 0.55;
      const turn = a + Math.max(12, lead);
      const end = reach - rnd() * 34 - (i % 2) * 26;
      const pts = [
        [from, a * 0.8],
        [from, turn],
        [to, Math.min(end, turn + Math.abs(to - from))],
        [to, end],
      ].map(place);
      trace(pts, 6, rnd());
    }
  };
  fan(26, H / 2 - 40, a * 1.62, ([u, v]) => [cx + u, cy + v]);
  fan(26, H / 2 - 40, a * 1.62, ([u, v]) => [cx + u, cy - v]);
  fan(22, W / 2 - 60, H / 2 - 90, ([u, v]) => [cx + v, cy + u]);
  fan(22, W / 2 - 60, H / 2 - 90, ([u, v]) => [cx - v, cy + u]);

  const map = new THREE.CanvasTexture(art);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const mask = new THREE.CanvasTexture(data);
  mask.anisotropy = 8;
  return { map, mask };
}

export function lidTexture(font) {
  const [c, g] = canvas(768, 768);
  const rnd = random(3);
  g.fillStyle = "#d3d5d8";
  g.fillRect(0, 0, 768, 768);
  for (let i = 0; i < 2200; i++) {
    const v = Math.floor(185 + rnd() * 65);
    g.fillStyle = `rgba(${v},${v},${v},.22)`;
    g.fillRect(rnd() * 768 - 200, Math.floor(rnd() * 768), 200 + rnd() * 500, 1);
  }
  g.fillStyle = PAINT.ink;
  g.font = `900 350px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillText("AI", 384, 470);
  g.beginPath();
  g.arc(84, 684, 17, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const LAYER_PAINT = [PAINT.marigold, PAINT.cobalt, PAINT.cream, PAINT.tomato, PAINT.ink];

// The screen shows the machine itself: which part is in view and how far apart it is.
export function createScreen(font, names) {
  const [c, g] = canvas(640, 912);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;

  const box = (x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };

  function draw(active, spread, time) {
    g.fillStyle = PAINT.paper;
    g.fillRect(0, 0, 640, 912);
    // Stack diagram
    g.fillStyle = PAINT.sky;
    box(36, 36, 568, 372, 34);
    for (let i = 4; i >= 0; i--) {
      const y = 222 + (i - 2) * (26 + spread * 38);
      const on = active === i;
      const shift = on ? 62 : 0;
      g.fillStyle = LAYER_PAINT[i];
      g.beginPath();
      g.moveTo(320 + shift, y - 40);
      g.lineTo(470 + shift, y);
      g.lineTo(320 + shift, y + 40);
      g.lineTo(170 + shift, y);
      g.closePath();
      g.fill();
      g.strokeStyle = PAINT.sky;
      g.lineWidth = 7;
      g.stroke();
    }
    // Part list
    g.textBaseline = "middle";
    for (let i = 0; i < 5; i++) {
      const y = 432 + i * 78;
      const on = active === i;
      g.fillStyle = on ? PAINT.ink : "#f6e6c6";
      box(36, y, 568, 66, 20);
      g.fillStyle = on ? PAINT.paper : PAINT.ink;
      g.font = `900 38px ${font}`;
      g.fillText(names[i], 66, y + 35);
      // Switch
      g.fillStyle = on ? PAINT.tomato : "#c9b997";
      box(500, y + 15, 76, 36, 18);
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(on ? 558 : 518, y + 33, 13, 0, Math.PI * 2);
      g.fill();
    }
    // Slider
    g.fillStyle = "#e7d5b0";
    box(36, 846, 568, 14, 7);
    g.fillStyle = PAINT.ink;
    box(36, 846, 20 + spread * 540, 14, 7);
    g.beginPath();
    g.arc(56 + spread * 528, 853, 25, 0, Math.PI * 2);
    g.fill();
    // Pointer moves down the list
    const k = (time * 0.32) % 5;
    const i = Math.floor(k);
    const f = Math.min(1, (k - i) / 0.35);
    const ease = f * f * (3 - 2 * f);
    const py = 432 + 40 + ((i + 4) % 5) * 78 * (1 - ease) + i * 78 * ease;
    g.save();
    g.translate(420, py);
    g.scale(2.1, 2.1);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 25);
    g.lineTo(6, 19.5);
    g.lineTo(10.5, 29);
    g.lineTo(15, 27);
    g.lineTo(10.7, 17.8);
    g.lineTo(18.5, 17.5);
    g.closePath();
    g.fillStyle = PAINT.ink;
    g.strokeStyle = "#fff";
    g.lineWidth = 3;
    g.stroke();
    g.fill();
    g.restore();
    texture.needsUpdate = true;
  }
  return { texture, draw };
}
