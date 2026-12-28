// Makes the pictures that phones show in place of this stage: one scene alone in a square, drawn moment by
// moment at full quality. Only the page that prepares those pictures loads this.
import { SCENES as DENTAL } from "../dental/DentalChapter";
import { SCENES as PROJECTS } from "../projects/ProjectScenes";
import { wantFull } from "./library";
import { clamp, createStage } from "./stage";

const GATHERED = 0.33; // share of a sequence in which the loose points find their places
const part = (x, from, to) => clamp((x - from) / (to - from));

// Gather, then scan; `end` is how far the scroll has got where the model is whole and nothing has moved on yet.
const play = (end = 1) => (x) => ({
  // The points have arrived a little past half of the mix, and waiting for the rest would show nothing new.
  soft: x < GATHERED ? part(x, 0, GATHERED) * 0.6 : 1,
  run: part(x, GATHERED, 1) * end,
});

// at(x): the moment at x, from 0 for the first frame to 1 for the last. dot: size of a point, as a share of the picture.
// room: left free round the model, where its loose points stray further than most.
const SHOTS = {
  tooth: { cfg: DENTAL.opening, at: (x) => ({ scan: x }), room: 0.075 },
  viewer: { cfg: DENTAL["3sixty"], at: play() },
  // This scan does not follow the scroll: the solid comes in first, then the jaw and the margin line.
  jaw: { cfg: DENTAL.atomica, at: (x) => ({ ...play()(x), warm: part(x, GATHERED, 0.7), run: part(x, 0.6, 1) }), dot: 0.0055 },
  margin: { cfg: DENTAL.editor, at: () => ({}) },
  "army-clash": { cfg: PROJECTS["army-clash"], at: play(0.5), dot: 0.0052, points: 30000 },
  hudur: { cfg: PROJECTS.hudur, at: play() },
  "receipt-digitizer": { cfg: PROJECTS["receipt-digitizer"], at: play() },
  "case-cloud": { cfg: PROJECTS["case-cloud"], at: play() },
  wodooh: { cfg: PROJECTS.wodooh, at: play() },
  "quran-competition": { cfg: PROJECTS["quran-competition"], at: play() },
  "toybox-smash": { cfg: PROJECTS["toybox-smash"], at: play() },
};

const STILL = { t: 0, soft: 1, warm: 1, run: 0.5, scan: 0 };
// About as many points, at about the size, as the live stage shows on a phone: more would close up at this scale.
const POINTS = 20000;
const DOT = 0.0068;
const EDGE = 0.04; // left free all round, as a share of the picture
const SAMPLES = [0, 0.2, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

const square = (size) => {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return c;
};

// Clear at the very edge and full from the free margin inwards, so a point in flight fades instead of being cut.
function edgeMask(size) {
  const c = square(size), g = c.getContext("2d");
  g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[size, 0], [0, size]]) {
    const ramp = g.createLinearGradient(0, 0, x, y);
    ramp.addColorStop(0, "transparent");
    ramp.addColorStop(EDGE, "#000");
    ramp.addColorStop(1 - EDGE, "#000");
    ramp.addColorStop(1, "transparent");
    g.fillStyle = ramp;
    g.fillRect(0, 0, size, size);
  }
  return c;
}

// The points spread out while they fly, so until they land they are kept to a soft ball and not a square.
function ballMask(size) {
  const c = square(size), g = c.getContext("2d");
  const fall = g.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.5);
  fall.addColorStop(0, "#000");
  fall.addColorStop(1, "transparent");
  g.fillStyle = fall;
  g.fillRect(0, 0, size, size);
  return c;
}

export async function openCapture({ size }) {
  wantFull();
  const holder = document.createElement("div");
  Object.assign(holder.style, { position: "fixed", left: "-9999px", top: "0", width: `${size}px`, height: `${size}px`, pointerEvents: "none" });
  document.body.append(holder);
  const edge = edgeMask(size), ball = ballMask(size);
  const probe = square(size).getContext("2d", { willReadFrequently: true });
  let open = null; // the one stage there is, and the framing found for it
  let closed = false;
  let queue = Promise.resolve();

  const draw = ({ stage, shot, frame }, x, more) =>
    stage.shoot({ ...STILL, ...frame, points: shot.points || POINTS, grain: size * (shot.dot || DOT), ...shot.at(x), ...more });

  // The part of the picture that is painted on over the whole sequence, as shares: [left, top, right, bottom].
  function extent(it, only) {
    let l = size, t = size, r = 0, b = 0;
    for (const x of SAMPLES) {
      probe.clearRect(0, 0, size, size);
      probe.drawImage(draw(it, x, { only, soft: 1, warm: 1 }), 0, 0);
      const { data } = probe.getImageData(0, 0, size, size);
      for (let i = 3, k = 0; i < data.length; i += 4, k++) {
        if (data[i] < 6) continue;
        const px = k % size, py = (k - px) / size;
        l = Math.min(l, px);
        r = Math.max(r, px + 1);
        t = Math.min(t, py);
        b = Math.max(b, py + 1);
      }
    }
    return [l, t, r, b].map((v) => v / size);
  }

  // Fill the square with the model as it turns, then pull in the shade under it until that fits too.
  function compose(it) {
    const { frame } = it;
    const floor = Boolean(it.shot.cfg.floor);
    const room = it.shot.room || EDGE + 0.01;
    const side = floor ? 0.07 : room, top = room, bottom = floor ? 0.09 : room;
    for (let pass = 0; pass < 4; pass++) {
      const [l, t, r, b] = extent(it, "model");
      if (r <= l || b <= t) throw new Error("The model did not draw");
      const k = Math.min((1 - side * 2) / (r - l), (1 - top - bottom) / (b - t));
      // Everything grows about the model's own place, so what is off centre moves out with it.
      frame.x = (0.5 + frame.x - (l + r) / 2) * k;
      frame.y = 0.5 - ((1 + top - bottom) / 2 + (0.5 - frame.y - (t + b) / 2) * k);
      frame.zoom *= k;
    }
    while (floor && frame.blot > 0.3) {
      const [l, t, r, b] = extent(it, "blot");
      if (Math.min(l, t, 1 - r, 1 - b) >= EDGE * 0.5) break;
      frame.blot *= 0.95;
    }
  }

  async function stageFor(name) {
    if (closed) throw new Error("The capture was closed");
    if (open?.name === name) return open;
    open?.stage.dispose();
    open = null;
    const shot = SHOTS[name];
    if (!shot) throw new Error(`No scene called "${name}"`);
    const stage = createStage({
      holder,
      scenes: [{ section: holder, slot: holder, texts: [], cfg: shot.cfg }],
      reduced: false,
      again: true,
      posed: true,
    });
    if (!stage) throw new Error("WebGL is not available");
    const it = { name, shot, stage, frame: { zoom: 0.6, x: 0, y: 0, blot: 1 } };
    try {
      if (!(await stage.ready())) throw new Error(`The models for "${name}" could not be made`);
      if (closed) throw new Error("The capture was closed");
      compose(it);
    } catch (error) {
      stage.dispose();
      throw error;
    }
    open = it;
    return it;
  }

  return {
    names: Object.keys(SHOTS),
    shoot(name, i, count) {
      const job = queue.then(async () => {
        const it = await stageFor(name);
        const out = square(size), g = out.getContext("2d");
        const x = count > 1 ? i / (count - 1) : 1;
        g.drawImage(draw(it, x), 0, 0);
        g.globalCompositeOperation = "destination-in";
        g.drawImage((it.shot.at(x).soft ?? 1) < 1 ? ball : edge, 0, 0);
        return out;
      });
      queue = job.catch(() => {});
      return job;
    },
    close() {
      closed = true;
      open?.stage.dispose();
      open = null;
      holder.remove();
    },
  };
}
