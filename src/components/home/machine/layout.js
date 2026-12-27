// Scroll stations: closed, exploded, the five layers, closed again.
export const OPEN = 0;
export const EXPLODED = 1;
export const FIRST_LAYER = 2;
export const LAST_LAYER = 6;
export const CLOSED = 7;

// Where the object may be, as fractions of the canvas: [left, top, right, bottom].
const FRAMES = {
  wide: [
    [0.455, 0.12, 0.985, 0.92],
    [0.46, 0.09, 0.8, 0.95],
    [0.485, 0.17, 0.98, 0.85],
    [0.49, 0.16, 0.975, 0.86],
    [0.485, 0.17, 0.98, 0.85],
    [0.485, 0.17, 0.98, 0.85],
    [0.485, 0.17, 0.98, 0.85],
    [0.455, 0.12, 0.985, 0.92],
  ],
  phone: [
    [0.06, 0.4, 0.94, 0.74],
    [0.03, 0.36, 0.66, 0.84],
    [0.05, 0.11, 0.95, 0.42],
    [0.08, 0.11, 0.92, 0.41],
    [0.05, 0.11, 0.95, 0.42],
    [0.05, 0.11, 0.95, 0.42],
    [0.05, 0.11, 0.95, 0.42],
    [0.08, 0.1, 0.92, 0.42],
  ],
  // Phones with the browser bars showing
  short: [
    [0.06, 0.4, 0.94, 0.69],
    [0.06, 0.39, 0.62, 0.8],
    [0.05, 0.13, 0.95, 0.345],
    [0.08, 0.13, 0.92, 0.345],
    [0.05, 0.13, 0.95, 0.345],
    [0.05, 0.13, 0.95, 0.345],
    [0.05, 0.13, 0.95, 0.345],
    [0.1, 0.12, 0.9, 0.375],
  ],
};

export const framesFor = (width, height) =>
  width >= 768 ? FRAMES.wide : height > 760 ? FRAMES.phone : FRAMES.short;
