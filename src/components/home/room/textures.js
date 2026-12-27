import * as THREE from "three";

function canvasTexture(w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { canvas, ctx: canvas.getContext("2d"), texture };
}

function pill(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** The lab screen: a turning scan with its margin line and control points. */
export function createScanTexture(points) {
  const { ctx, texture } = canvasTexture(560, 420);
  function draw(t) {
    pill(ctx, 0, 0, 560, 420, 0, "#14215f");
    ctx.strokeStyle = "rgba(255,255,255,.13)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(230, 362, 40 + i * 28, 9 + i * 7, 0, 0, 7);
      ctx.stroke();
    }
    const s = Math.sin(t * 0.7);
    const c = Math.cos(t * 0.7);
    const k = 196;
    const base = 358;
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i] * c - points[i + 2] * s;
      const z = points[i] * s + points[i + 2] * c;
      const near = 0.5 + z * 0.7;
      ctx.fillStyle = near > 0.45 ? "#ffd27a" : "#6f84ea";
      const r = 2.4 + near * 2.6;
      ctx.fillRect(230 + x * k, base - (points[i + 1] + 0.835) * k + z * 24, r, r);
    }
    // Margin line
    const neck = base - 0.835 * k;
    ctx.strokeStyle = "#ff6a4a";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(230, neck, 0.47 * k, 15, 0, 0, 7);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.7;
      const front = Math.sin(a) > -0.1;
      ctx.fillStyle = front ? "#fff6e4" : "#8b97d8";
      ctx.beginPath();
      ctx.arc(230 + Math.cos(a) * 0.47 * k, neck + Math.sin(a) * 15, front ? 9 : 6, 0, 7);
      ctx.fill();
    }
    // Tool column
    pill(ctx, 436, 28, 96, 364, 26, "#fff6e4");
    ["#e2361f", "#f7a413", "#1f45c9", "#1f8a57"].forEach((tone, i) => {
      const on = Math.floor(t * 0.35) % 4 === i;
      pill(ctx, 452, 46 + i * 84, 64, 68, 20, on ? "#1b2150" : "#ffe2ad");
      pill(ctx, 470, 66 + i * 84, 28, 28, 14, tone);
    });
    texture.needsUpdate = true;
  }
  return { texture, draw };
}

const PRAYERS = [
  ["Fajr", 0.2],
  ["Dhuhr", 0.5],
  ["Asr", 0.65],
  ["Maghrib", 0.77],
  ["Isha", 0.87],
];

/** Prayer dial. Names and the shape of a day only, no invented times. */
export function createPhoneTexture(font) {
  const { ctx, texture } = canvasTexture(512, 1024);
  const angle = (f) => Math.PI / 2 + f * Math.PI * 2;

  function draw(t, night) {
    const g = ctx.createLinearGradient(0, 0, 0, 1024);
    const mix = (a, b) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * night)).join(",")})`;
    g.addColorStop(0, mix([14, 112, 96], [16, 22, 74]));
    g.addColorStop(0.65, mix([24, 150, 112], [34, 48, 132]));
    g.addColorStop(1, mix([247, 178, 70], [70, 70, 160]));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 1024);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff8ea";
    ctx.font = `800 58px ${font}`;
    ctx.fillText("Hudur", 256, 128);

    const cx = 256;
    const cy = 420;
    const r = 172;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,248,234,.22)";
    ctx.lineWidth = 30;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 7);
    ctx.stroke();
    // The day arc, Fajr to Maghrib
    ctx.strokeStyle = "#ffc04a";
    ctx.beginPath();
    ctx.arc(cx, cy, r, angle(0.2), angle(0.77));
    ctx.stroke();

    const now = 0.685 + (0.915 - 0.685) * night + Math.sin(t * 0.12) * 0.008;
    let next = PRAYERS.findIndex(([, f]) => f > now);
    if (next < 0) next = 0;
    PRAYERS.forEach(([, f], i) => {
      const a = angle(f);
      ctx.fillStyle = i === next ? "#e2361f" : "#fff8ea";
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, i === next ? 21 : 12, 0, 7);
      ctx.fill();
    });
    const a = angle(now);
    ctx.fillStyle = "#fff8ea";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 31, 0, 7);
    ctx.fill();
    ctx.fillStyle = night > 0.5 ? "#22307f" : "#f7a413";
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 19, 0, 7);
    ctx.fill();

    ctx.fillStyle = "#fff8ea";
    ctx.font = `800 62px ${font}`;
    ctx.fillText(PRAYERS[next][0], cx, cy - 8);
    ctx.font = `700 27px ${font}`;
    ctx.fillText("is next", cx, cy + 46);

    PRAYERS.forEach(([name], i) => {
      const y = 676 + i * 62;
      if (i === next) pill(ctx, 52, y - 27, 408, 54, 27, "#fff8ea");
      ctx.fillStyle = i === next ? "#1b2150" : "#fff8ea";
      ctx.textAlign = "left";
      ctx.font = `800 31px ${font}`;
      ctx.fillText(name, 82, y + 1);
      ctx.beginPath();
      ctx.arc(424, y, i === next ? 11 : 7, 0, 7);
      ctx.fillStyle = i === next ? "#e2361f" : "rgba(255,248,234,.7)";
      ctx.fill();
    });
    texture.needsUpdate = true;
  }
  return { texture, draw };
}

/** Drawing pinned to the drafting table. */
export function createBlueprintTexture() {
  const { ctx, texture } = canvasTexture(1024, 640);
  ctx.fillStyle = "#2450d6";
  ctx.fillRect(0, 0, 1024, 640);
  ctx.strokeStyle = "rgba(255,255,255,.13)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= 1024; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 640);
    ctx.stroke();
  }
  for (let y = 0; y <= 640; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  ctx.strokeStyle = "#fff1d6";
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 976, 592);
  const gear = (cx, cy, R, teeth) => {
    ctx.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2;
      const r = i % 4 < 2 ? R : R * 0.84;
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.stroke();
    [0.62, 0.2].forEach((k) => {
      ctx.beginPath();
      ctx.arc(cx, cy, R * k, 0, 7);
      ctx.stroke();
    });
    ctx.save();
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 10, 6, 10]);
    ctx.beginPath();
    ctx.moveTo(cx - R * 1.2, cy);
    ctx.lineTo(cx + R * 1.2, cy);
    ctx.moveTo(cx, cy - R * 1.2);
    ctx.lineTo(cx, cy + R * 1.2);
    ctx.stroke();
    ctx.restore();
  };
  gear(760, 270, 170, 16);
  // Side view with a dimension line
  ctx.strokeRect(90, 400, 300, 60);
  ctx.strokeRect(200, 370, 80, 120);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(90, 540);
  ctx.lineTo(390, 540);
  ctx.moveTo(90, 520);
  ctx.lineTo(90, 560);
  ctx.moveTo(390, 520);
  ctx.lineTo(390, 560);
  ctx.stroke();
  texture.needsUpdate = true;
  return texture;
}

/** Soft rounded blot for contact shadows. */
export function createBlotTexture(core = 0.32) {
  const size = 128;
  const { canvas, ctx, texture } = canvasTexture(size, size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = Math.max(Math.abs((x + 0.5) / size - 0.5) * 2 - core, 0) / (1 - core);
      const dy = Math.max(Math.abs((y + 0.5) / size - 0.5) * 2 - core, 0) / (1 - core);
      const d = Math.min(Math.hypot(dx, dy), 1);
      const a = 1 - d * d * (3 - 2 * d);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = a * 255;
    }
  ctx.putImageData(img, 0, 0);
  texture.image = canvas;
  texture.needsUpdate = true;
  return texture;
}
