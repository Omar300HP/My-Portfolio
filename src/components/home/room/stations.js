// Where each station is, how the camera frames it, and which chapter of the page it belongs to.
// view.half is the half width and half height that must stay in frame, in room units.
export const STATIONS = [
  {
    id: "lab", label: "Dental lab", tip: "Dental lab", chapter: "dental", primary: true,
    view: { at: [-1.8, 2.8, 0.3], az: 0.36, el: 0.24, half: [2.55, 3.0] },
    hit: { p: [-1.75, 2.5, 0.35], s: [4, 5.2, 3.6] }, anchor: [-1.65, 5.3, 0.35],
  },
  {
    id: "ai", label: "AI", tip: "AI bench", chapter: "projects",
    view: { at: [3.4, 1.95, 2.6], az: 0.5, el: 0.4, half: [2.75, 2.15] },
    hit: { p: [3.48, 1.9, 2.5], s: [4.8, 3.8, 2.4] }, anchor: [3.4, 4.1, 2.0],
  },
  {
    id: "3d", label: "3D", tip: "3D printing corner", chapter: "dental",
    view: { at: [-4.1, 3.3, -3.75], az: 0.9, el: 0.3, half: [2.5, 2.5] },
    hit: { p: [-3.9, 2.9, -3.8], s: [4.2, 5.4, 2.6] }, anchor: [-3.6, 5.7, -3.9],
  },
  {
    id: "full-stack", label: "Full-stack", tip: "Full-stack machine", chapter: "machine",
    view: { at: [3.95, 2.4, -3.9], az: 0.34, el: 0.27, half: [2.2, 2.6] },
    hit: { p: [4.1, 2.3, -3.9], s: [4.0, 4.8, 2.0] }, anchor: [4.3, 5.2, -4.0],
  },
  {
    id: "projects", label: "Projects", tip: "Projects", chapter: "projects",
    view: { at: [-2.2, 1.75, 3.6], az: 0.6, el: 0.42, half: [3.2, 2.2] },
    hit: { p: [-5.2, 2.5, 2.4], s: [2.6, 5, 5] }, also: { p: [-0.65, 0.65, 3.55], s: [2.6, 1.3, 2.2] }, anchor: [-4.6, 4.7, 3.4],
  },
  {
    id: "history", label: "History", tip: "Work history", chapter: "history",
    view: { at: [0.1, 3.2, -4.3], az: 0.3, el: 0.33, half: [2.6, 2.75] },
    hit: { p: [0.1, 3.0, -4.1], s: [3.9, 5.6, 2.2] }, anchor: [0.1, 5.95, -4.7],
  },
  {
    id: "contact", label: "Contact", tip: "Post box", chapter: "contact",
    view: { at: [-2.15, 1.0, 4.4], az: 0.5, el: 0.26, half: [1.15, 1.35] },
    hit: { p: [-2.2, 0.9, 4.4], s: [1.3, 1.9, 1.2] }, anchor: [-2.25, 1.95, 4.4],
  },
];

export const OVERVIEW = { at: [-0.1, 1.8, -0.1], az: 0.76, el: 0.45, half: [8.7, 6.9] };

export const stationById = (id) => STATIONS.find((s) => s.id === id) || null;

/** The station before (-1) or after (1) this one, going round at the ends. */
export const stationBeside = (id, step) => STATIONS[(STATIONS.findIndex((s) => s.id === id) + step + STATIONS.length) % STATIONS.length];

// Stations live under their own prefix so they never clash with the chapters' anchors.
export const hashOf = (id) => `room-${id}`;
