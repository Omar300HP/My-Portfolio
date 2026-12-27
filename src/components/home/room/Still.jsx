// The room as a flat picture, on screen with the first words and kept until the real one is ready.
// It goes through the same projection as the camera, so the room fades in exactly on top of it.
import { OVERVIEW } from "./stations";
import home from "../home.module.css";
import css from "./still.module.css";

const { at, az, el, half } = OVERVIEW;
const [sa, ca, se, ce] = [Math.sin(az), Math.cos(az), Math.sin(el), Math.cos(el)];

/** Draws for a camera at one distance: the further away, the flatter the picture. */
function draw(distance) {
  const spot = ([px, py, pz]) => {
    const [x, y, z] = [px - at[0], py - at[1], pz - at[2]];
    const k = distance / (distance - (x * sa * ce + y * se + z * ca * ce));
    return [(x * ca - z * sa) * k, (x * sa * se - y * ce + z * ca * se) * k];
  };
  const path = (points) => `M${points.map((p) => spot(p).map((v) => v.toFixed(2)).join(" ")).join("L")}Z`;
  const floor = (x0, x1, z0, z1, y) => path([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);
  const back = (x0, x1, y0, y1, z) => path([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
  const side = (z0, z1, y0, y1, x) => path([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]]);
  const disc = (x, z, r, y) =>
    path(Array.from({ length: 28 }, (_, i) => [x + Math.cos((i / 14) * Math.PI) * r, y, z + Math.sin((i / 14) * Math.PI) * r]));
  const arch = (r, bottom) =>
    path([[-6, bottom, 0.3 - r], [-6, bottom, 0.3 + r], ...Array.from({ length: 13 }, (_, i) => [-6, 3.55 + Math.sin((i / 12) * Math.PI) * r, 0.3 + Math.cos((i / 12) * Math.PI) * r])]);
  // Only the three faces the camera can see
  const block = (x0, x1, y0, y1, z0, z1, tones) => [
    [tones[0], side(z0, z1, y0, y1, x1)], [tones[1], back(x0, x1, y0, y1, z1)], [tones[2], floor(x0, x1, z0, z1, y1)],
  ];
  const [sx, sy] = spot([0.6, -2.3, 0.6]);
  return {
    shadow: { cx: sx.toFixed(2), cy: sy.toFixed(2) },
    shapes: [
      ...block(-6.4, 6.1, -1.12, -0.6, -5.4, 5.1, ["under", "under", "under"]),
      ...block(-6.62, 6.32, -0.72, -0.1, -5.62, 5.32, ["trim", "trim", "trim"]),
      ...block(-6.5, 6.12, -0.1, 6.3, -5.5, -5, ["trimSide", "trim", "trim"]),
      ...block(-6.5, -6, -0.1, 6.3, -5.5, 5.12, ["trim", "trimSide", "trim"]),
      ["wood", floor(-6, 6, -5, 5, 0)],
      ["wall", back(-6, 5.97, 1.72, 6.07, -5)], ["panel", back(-6, 5.97, 0, 1.62, -5)],
      ["wallSide", side(-5, 4.98, 1.72, 6.07, -6)], ["panel", side(-5, 4.98, 0, 1.62, -6)],
      ["trim", arch(1.47, 1.8)], ["sky", arch(1.2, 2.05)],
      ["frame", back(-2.05, 2.25, 2.87, 5.37, -4.9)], ["panel", back(-1.92, 2.12, 3, 5.24, -4.9)],
      ["rug", disc(-1.65, 0.35, 2.95, 0.05)], ["dark", disc(-1.65, 0.35, 2.12, 0.16)], ["trim", disc(-1.65, 0.35, 1.84, 0.36)], ["panel", disc(-1.65, 0.35, 1.6, 0.48)],
      ...block(4.45, 5.87, 0, 4.2, -4.8, -3.35, ["dark", "dark", "dark"]),
      ...block(1.1, 5.9, 0, 1.36, 1.5, 3.6, ["trimSide", "trim", "wood"]),
      ...block(0.95, 6, 1.36, 1.5, 1.35, 3.75, ["frame", "frame", "wood"]),
    ],
  };
}

// Phones see the room from much further away than wide screens do
const PICTURES = [["wide", draw(45)], ["narrow", draw(108)]];

export default function Still({ night, hidden }) {
  return PICTURES.map(([name, { shadow, shapes }]) => (
    <div key={name} className={`${home.overviewFrame} ${css.still} ${css[name]}`} data-night={night} data-hidden={hidden}>
      <svg
        viewBox={`${-half[0]} ${-half[1]} ${half[0] * 2} ${half[1] * 2}`}
        aria-hidden="true"
        focusable="false"
      >
        <radialGradient id={`room-shadow-${name}`}>
          <stop offset="0.35" className={css.shade} />
          <stop offset="1" className={css.shade} stopOpacity="0" />
        </radialGradient>
        <ellipse {...shadow} rx="8.6" ry="4.1" fill={`url(#room-shadow-${name})`} opacity="0.6" />
        {shapes.map(([tone, d]) => <path key={d} className={css[tone]} d={d} />)}
      </svg>
    </div>
  ));
}
