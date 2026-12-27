// Stands where a 3D model will be until that model has been drawn: a small cube that builds itself, and a
// few words. All CSS, so it is there with the first words and keeps moving while the page is busy.
import css from "./loader.module.css";

// Eight small cubes in the order they are laid: bottom before top, back before front
const PIECES = [0, 1].flatMap((up) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([right, front]) => ({
  "--x": right - front,
  "--y": right + front - up * 2,
})));

/** Hidden from screen readers: every word on the page can be read without the models. */
export default function Loader({ on, label = "Loading 3D model", className = "" }) {
  return (
    <div className={`${css.loader} ${className}`} data-on={on} aria-hidden="true">
      <div className={css.plate}>
        <div className={css.cube}>
          {PIECES.map((place, i) => <span key={i} style={place} />)}
        </div>
        <p>{label}</p>
      </div>
    </div>
  );
}

/** Without JavaScript no model will ever come, so nothing should say it will. */
export function NoLoaders() {
  return (
    <noscript>
      <style>{`.${css.loader} { display: none !important }`}</style>
    </noscript>
  );
}
