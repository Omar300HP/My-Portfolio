// The way round the room on a phone: one card for the whole room and one for each station, swiped sideways.
// The words are in the server's HTML at every width, and CSS shows them on phones only.
import { useCallback, useEffect, useRef, useState } from "react";
import { jobs, person, projects } from "@/content/portfolio";
import { CONTENT, discipline, job } from "./Panel";
import { STATIONS } from "./stations";
import css from "./phoneDeck.module.css";

const QUIET = 120; // ms without a scroll event that count as standing still, where there is no scrollend
const NAMED = 4; // projects named on their card, so it stays at three lines on the narrowest phones

const WHOLE = { id: null, title: "The whole room" };
const CARDS = [WHOLE, ...STATIONS.map(({ id, chapter }) => ({ id, chapter, title: CONTENT[id].title, cta: CONTENT[id].cta }))];
const indexOf = (id) => CARDS.findIndex((c) => c.id === id);

const [latest, ...earlier] = jobs.map((j) => j.company);

const TEXT = {
  lab: (
    <>
      <span className={css.line}><strong>{job("atomica").company}:</strong> AI dental design</span>{" "}
      <span className={css.line}><strong>{job("3sixty").company}:</strong> 3D implantology portals</span>
    </>
  ),
  ai: discipline("ai").line,
  "3d": discipline("3d").line,
  "full-stack": discipline("fullstack").line,
  projects: `${projects.slice(0, NAMED).map((p) => p.name).join(", ")} and ${projects.length - NAMED} more`,
  history: `${latest} now. Before that ${earlier.slice(0, -1).join(", ")} and ${earlier[earlier.length - 1]}.`,
  contact: <a className={css.mail} href={`mailto:${person.email}`}>{person.email}</a>,
};

/** onSettle(id): the visitor stopped on this card. open: the station the room shows, whoever chose it. */
export default function PhoneDeck({ phone, reduced, open, onSettle, onChapter }) {
  const [centre, setCentre] = useState(0);
  const list = useRef(null);
  const now = useRef(0); // the card that belongs to the open station
  const aim = useRef(null); // the card a scroll of our own is on its way to
  const told = useRef(undefined); // the last station this deck reported, which it need not scroll to
  const placed = useRef(false);

  // Every card is as wide as the next, so the snap points are evenly spaced
  const pitch = () => {
    const cards = list.current.children;
    return (cards[cards.length - 1].offsetLeft - cards[0].offsetLeft) / (cards.length - 1);
  };

  const scrollToCard = useCallback((index, smooth) => {
    const left = index * pitch();
    aim.current = Math.abs(list.current.scrollLeft - left) < 2 ? null : index;
    list.current.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
  }, []);

  // The room, a link or the Back button chose a station: bring its card along
  useEffect(() => {
    now.current = indexOf(open);
    if (!phone) {
      placed.current = false;
      return;
    }
    const own = placed.current && told.current === open;
    told.current = undefined;
    if (!own) scrollToCard(now.current, placed.current && !reduced);
    placed.current = true;
  }, [open, phone, reduced, scrollToCard]);

  // The other way round: the deck came to rest on a card, so the room follows
  useEffect(() => {
    const el = list.current;
    if (!phone) return undefined;
    let frame = 0;
    let quiet = 0;
    let width = el.clientWidth;
    const nearest = () => Math.min(Math.max(Math.round(el.scrollLeft / pitch()), 0), CARDS.length - 1);
    const settle = () => {
      const index = nearest();
      // Between two cards: a finger is holding it there, or the page was too busy to send scroll events
      if (Math.abs(el.scrollLeft - index * pitch()) > 8) return;
      const due = aim.current;
      aim.current = null;
      if (due !== null && due !== index) return; // our own scroll has yet to set off
      told.current = CARDS[index].id;
      onSettle(CARDS[index].id);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setCentre(nearest());
      });
      clearTimeout(quiet);
      quiet = setTimeout(settle, QUIET);
    };
    const takeOver = () => { aim.current = null; };
    // Turning the phone moves the snap points, which is not a swipe
    const resized = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      if (width) scrollToCard(now.current, false);
    });
    resized.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("scrollend", settle);
    el.addEventListener("pointerdown", takeOver, { passive: true });
    el.addEventListener("wheel", takeOver, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(quiet);
      resized.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", settle);
      el.removeEventListener("pointerdown", takeOver);
      el.removeEventListener("wheel", takeOver);
    };
  }, [phone, onSettle, scrollToCard]);

  const jump = (index) => {
    scrollToCard(index, !reduced);
    told.current = CARDS[index].id;
    onSettle(CARDS[index].id);
  };

  return (
    <div className={css.deck}>
      <nav className={css.dots} aria-label="Workshop stations">
        {CARDS.map((c, i) => (
          <button
            key={c.title}
            type="button"
            aria-label={c.title}
            aria-current={centre === i ? "true" : undefined}
            onClick={() => jump(i)}
          />
        ))}
      </nav>
      {/* Safari drops the list role from lists without bullets */}
      <ul ref={list} className={css.cards} role="list" aria-label="Walk round the workshop">
        {CARDS.map((c, i) => (
          <li key={c.title} className={css.card} data-centre={centre === i}>
            <h2>{c.title}</h2>
            {c.id ? (
              <>
                <p>{TEXT[c.id]}</p>
                <a
                  className={css.cta}
                  href={`#${c.chapter}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onChapter(c.chapter);
                  }}
                >
                  {c.cta}
                </a>
              </>
            ) : (
              <>
                <p>Swipe to walk round the workshop.</p>
                <svg className={css.hint} viewBox="0 0 44 24" aria-hidden="true" focusable="false">
                  <path d="M3 12h37M30 3l10 9-10 9" />
                </svg>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
