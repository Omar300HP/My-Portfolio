import { useEffect, useState } from "react";
import { SHEETS, STILL } from "./sheets";

const NAMES = Object.keys(SHEETS);
const SOURCES = [
  () => import("@/components/home/scan/capture"),
  () => import("@/components/home/machine/capture"),
];
const owners = new Map(); // name -> the source that draws it, learnt as they are opened

async function open(name, size) {
  for (const source of owners.has(name) ? [owners.get(name)] : SOURCES) {
    const { openCapture } = await source();
    const capture = await openCapture({ size });
    capture.names.forEach((known) => owners.set(known, source));
    if (capture.names.includes(name)) return capture;
    capture.close();
  }
  throw new Error(`Nothing can draw "${name}"`);
}

async function encode(canvas, quality) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob) throw new Error("Could not encode the picture");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function shootSheet(name) {
  const { count, cols, cell, skip = 0 } = SHEETS[name];
  let sheet = null;
  if (count > 1) {
    const out = document.createElement("canvas");
    out.width = cols * cell;
    out.height = Math.ceil(count / cols) * cell;
    const context = out.getContext("2d");
    const capture = await open(name, cell);
    try {
      for (let i = 0; i < count; i++) {
        const frame = await capture.shoot(name, i + skip, count + skip);
        context.drawImage(frame, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell);
      }
    } finally {
      capture.close();
    }
    sheet = await encode(out, name === "tooth" ? 0.55 : 0.5);
  }
  const capture = await open(name, STILL);
  try {
    const still = await encode(await capture.shoot(name, count - 1 + skip, count + skip), 0.82);
    return { sheet, still };
  } finally {
    capture.close();
  }
}

// One at a time: each capture holds a WebGL context of its own
let queue = Promise.resolve();
function captureSheet(name) {
  const next = queue.then(async () => {
    if (!SHEETS[name]) throw new Error(`Unknown name "${name}"`);
    // Text painted into textures needs the font to be in before the first shot
    const font = getComputedStyle(document.body).fontFamily;
    await Promise.all([700, 800, 900].map((w) => document.fonts.load(`${w} 100px ${font}`).catch(() => {})));
    return shootSheet(name);
  });
  queue = next.catch(() => {});
  return next;
}

export default function Capture({ font }) {
  const [busy, setBusy] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    // On the body, where a capture that reads the page's font will find it
    const before = document.body.style.fontFamily;
    document.body.style.fontFamily = font;
    window.captureSheet = captureSheet;
    window.captureNames = NAMES;
    return () => {
      document.body.style.fontFamily = before;
      delete window.captureSheet;
      delete window.captureNames;
    };
  }, [font]);

  const preview = async (name) => {
    setBusy(name);
    setResult(null);
    try {
      setResult({ name, ...(await captureSheet(name)) });
    } catch (error) {
      setResult({ name, error: String(error) });
    }
    setBusy(null);
  };

  return (
    <div style={{ padding: 24 }}>
      <h1>Frame sheets</h1>
      <ul>
        {NAMES.map((name) => (
          <li key={name}>
            <button type="button" disabled={busy !== null} onClick={() => preview(name)}>
              Preview
            </button>{" "}
            {name} ({SHEETS[name].count}){busy === name && " - drawing..."}
          </li>
        ))}
      </ul>
      {result && (
        <section>
          <h2>{result.name}</h2>
          {result.error && <p>{result.error}</p>}
          {["still", "sheet"].map(
            (kind) =>
              result[kind] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={kind} src={result[kind]} alt={`${result.name} ${kind}`} style={{ maxWidth: "100%" }} />
              )
          )}
        </section>
      )}
    </div>
  );
}
