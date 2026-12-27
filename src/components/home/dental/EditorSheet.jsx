import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useStage } from "../scan/useStage";
import MarginEditor from "./MarginEditor";
import s from "./dental.module.css";
import css from "./editorSheet.module.css";

/**
 * The margin line editor over the whole screen, with a canvas of its own that lives only while it is open.
 * `chapter` lends it the page's font; `opener` gets the focus back, or `heading` where the button is not shown.
 */
export default function EditorSheet({ scene, chapter, opener, heading, onClose }) {
  const root = useRef(null);
  const holder = useRef(null);
  const close = useRef(null);
  const setApi = useRef(null);
  const margin = useRef(null);
  // The sheet hangs off the body, outside the element that sets the page's font.
  const [font] = useState(() => getComputedStyle(chapter.current).fontFamily);

  const connect = useCallback((receive) => {
    setApi.current = receive;
    if (receive && margin.current) receive(margin.current);
  }, []);

  const { gl, waiting } = useStage({
    root,
    holder,
    configs: { editor: scene },
    options: {
      onMargin(api) {
        margin.current = api;
        setApi.current?.(api);
      },
    },
  });

  // Modal: the page behind cannot be reached or scrolled, and Escape leaves
  useEffect(() => {
    const page = document.getElementById("__next");
    const html = document.documentElement;
    const overflow = html.style.overflow;
    const from = opener.current;
    const title = heading.current;
    page.setAttribute("inert", "");
    // Hiding the overflow keeps the scroll position, so nothing jumps.
    html.style.overflow = "hidden";
    close.current.focus({ preventScroll: true });
    const key = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      page.removeAttribute("inert");
      html.style.overflow = overflow;
      if (from.getClientRects().length) {
        from.focus({ preventScroll: true });
        return;
      }
      // The page was widened meanwhile and has a new layout. A frame later, so Back has done its own scrolling.
      requestAnimationFrame(() => {
        title.closest("[data-scene]").scrollIntoView();
        title.focus({ preventScroll: true });
      });
    };
  }, [opener, heading, onClose]);

  return createPortal(
    <div
      ref={root}
      className={`${s.root} ${css.sheet}`}
      style={{ fontFamily: font }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dental-sheet-title"
      aria-describedby="dental-sheet-hint"
      tabIndex={-1}
      data-gl={gl ? "on" : "off"}
      data-chapter
    >
      <div ref={holder} className={css.holder} data-stage aria-hidden="true" />
      <div className={css.body} data-scene="editor">
        <div className={css.top} data-text>
          <h2 id="dental-sheet-title" className={css.title}>
            Try the margin line
          </h2>
          <button ref={close} type="button" className={css.close} aria-label="Close the editor" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <p id="dental-sheet-hint" className={css.hint} data-text>
          Drag a point. Tap the line to add one. Drag beside the tooth to turn it.
        </p>
        <p className={s.none}>The editor needs WebGL, which this browser has turned off.</p>
        <MarginEditor connect={connect} slotClass={css.area} waiting={waiting("editor")} full />
      </div>
    </div>,
    document.body
  );
}
