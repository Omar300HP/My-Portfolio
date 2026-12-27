// The machine chapter on a phone: a picture that comes apart as it scrolls by, then the five layers
// as cards to swipe through. No pinning and no live 3D.
import { useEffect, useRef, useState } from "react";
import Frames from "@/components/home/phone/Frames";
import { useMedia } from "@/hooks/useMedia";
import { PHONE } from "@/lib/quality";
import { LAYERS } from "./content";
import css from "./phoneMachine.module.css";

const STILL = "(prefers-reduced-motion: reduce)";

// Shared with the pinned desktop version, so the two cannot drift apart
export const TITLE = "Full stack, taken apart.";
export const INTRO =
  "A mechanical engineer's view of a product: five layers that have to mesh, from the screen down to the data.";

export function Marked({ text, mark }) {
  const at = mark ? text.indexOf(mark) : -1;
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark>{mark}</mark>
      {text.slice(at + mark.length)}
    </>
  );
}

// Without JavaScript nothing can be tapped open, so nothing is folded and no button is offered
const NO_SCRIPT = `<style>
.${css.tabs},.${css.card} .${css.more}{display:none!important}
.${css.card} .${css.proof} li{display:list-item!important}
</style>`;

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Where the deck rests with card i in front. The last card cannot reach the left edge.
const restAt = (list, i) =>
  Math.min(list.children[i].offsetLeft - list.children[0].offsetLeft, list.scrollWidth - list.clientWidth);

export default function PhoneMachine() {
  const picture = useRef(null);
  const frames = useRef(null);
  const deck = useRef(null);
  const phone = useMedia(PHONE);
  const reduced = useMedia(STILL);
  const [card, setCard] = useState(0);
  const [open, setOpen] = useState({});

  // The machine comes apart while the picture's centre climbs from 85% to 45% of the screen.
  // With reduced motion it is never told to move, and stays on the exploded still.
  useEffect(() => {
    // The hooks are still false on the first render, so ask the browser itself
    if (!window.matchMedia(PHONE).matches || window.matchMedia(STILL).matches) return undefined;
    const box = picture.current;
    let tick = 0;
    let near = false;
    const draw = () => {
      tick = 0;
      const { top, height } = box.getBoundingClientRect();
      const centre = (top + height / 2) / window.innerHeight;
      frames.current?.set(clamp01((0.85 - centre) / 0.4));
    };
    const onScroll = () => {
      if (!tick) tick = requestAnimationFrame(draw);
    };
    // The margin has the closed machine in place before the picture can be seen
    const seen = new IntersectionObserver(
      ([e]) => {
        // One more draw on the way out, so a fast swipe does not leave it half open
        if (e.isIntersecting || near) onScroll();
        near = e.isIntersecting;
        if (near) window.addEventListener("scroll", onScroll, { passive: true });
        else window.removeEventListener("scroll", onScroll);
      },
      { rootMargin: "25% 0px" }
    );
    seen.observe(box);
    return () => {
      seen.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(tick);
    };
  }, [phone, reduced]);

  // Swiping the deck moves the filled button along with it
  useEffect(() => {
    const list = deck.current;
    let tick = 0;
    const read = () => {
      tick = 0;
      let nearest = 0;
      for (let i = 1; i < LAYERS.length; i++) {
        const off = Math.abs(restAt(list, i) - list.scrollLeft);
        if (off < Math.abs(restAt(list, nearest) - list.scrollLeft)) nearest = i;
      }
      setCard(nearest);
    };
    const onScroll = () => {
      if (!tick) tick = requestAnimationFrame(read);
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      list.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(tick);
    };
  }, []);

  const show = (i) => deck.current.scrollTo({ left: restAt(deck.current, i), behavior: reduced ? "auto" : "smooth" });

  return (
    <div className={css.phone}>
      <noscript dangerouslySetInnerHTML={{ __html: NO_SCRIPT }} />
      <h2 className={css.title}>{TITLE}</h2>
      <p className={css.intro}>{INTRO}</p>
      <div ref={picture} className={css.whole}>
        <Frames name="machine" ref={frames} scrub />
      </div>

      <div className={css.tabs} role="group" aria-label="Layers of the machine">
        {LAYERS.map((layer, i) => (
          <button key={layer.id} type="button" aria-current={card === i ? "step" : undefined} onClick={() => show(i)}>
            {layer.name}
          </button>
        ))}
      </div>

      <div ref={deck} className={css.deck}>
        {LAYERS.map((layer) => {
          const list = `machine-proof-${layer.id}`;
          const unfolded = Boolean(open[layer.id]);
          return (
            <article key={layer.id} className={css.card}>
              <div className={css.part}>
                <Frames name={`layer-${layer.id}`} />
              </div>
              <h3>{layer.name}</h3>
              <p className={css.line}>
                <Marked text={layer.line} mark={layer.mark} />
              </p>
              <ul id={list} className={css.proof} data-open={unfolded}>
                {layer.proof.map(([name, text]) => (
                  <li key={text}>
                    <strong>{name}</strong> {text}
                  </li>
                ))}
              </ul>
              {layer.proof.length > 2 && (
                <button
                  type="button"
                  className={css.more}
                  aria-expanded={unfolded}
                  aria-controls={list}
                  onClick={() => setOpen((now) => ({ ...now, [layer.id]: !unfolded }))}
                >
                  {unfolded ? "Hide details" : "Show details"}
                </button>
              )}
              <ul className={css.pills} aria-label="Parts and tools">
                {layer.callouts.map(([text]) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>

      <a className={css.end} href="#projects">
        See the projects
      </a>
    </div>
  );
}
