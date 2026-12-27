import { useEffect, useRef, useState } from "react";
import { person } from "@/content/portfolio";
import css from "./closing.module.css";

const LINKS = [
  ["dental", "Dental work"],
  ["machine", "Full-stack"],
  ["projects", "Projects"],
  ["history", "History"],
  ["contact", "Contact"],
];

/** Appears once the room has scrolled away. It sits on its own navy ground, so it reads over every colour. */
export default function SiteHeader({ onChapter }) {
  const [shown, setShown] = useState(false);
  const [current, setCurrent] = useState(null);
  const [menu, setMenu] = useState(false);
  const toggle = useRef(null);

  // Observers, so that scrolling costs nothing here until something actually changes
  useEffect(() => {
    // Shown once the bottom of the room has passed 90px from the top
    const room = document.getElementById("room");
    let top = null;
    if (room) {
      top = new IntersectionObserver((entries) => setShown(!entries[entries.length - 1].isIntersecting), { rootMargin: "-90px 0px 0px 0px" });
      top.observe(room);
    } else setShown(true);

    const passed = new Set();
    let reach = null;
    let height = -1;
    // A chapter can arrive after this header (its code is split off), so keep looking until all are there
    const late = new MutationObserver(() => find());
    const find = () => {
      const found = LINKS.map(([id]) => document.getElementById(id)).filter(Boolean);
      found.forEach((el) => reach.observe(el));
      if (found.length === LINKS.length) late.disconnect();
    };
    // The root runs from far above the page down to a line 40% down the screen,
    // so a chapter is inside it exactly when its top has passed that line.
    const watch = () => {
      if (window.innerHeight === height) return;
      height = window.innerHeight;
      reach?.disconnect();
      passed.clear();
      reach = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => (e.isIntersecting ? passed.add(e.target.id) : passed.delete(e.target.id)));
          setCurrent(LINKS.reduce((last, [id]) => (passed.has(id) ? id : last), null));
        },
        { rootMargin: `100000px 0px -${Math.round(height * 0.6)}px 0px` }
      );
      find();
    };
    watch();
    late.observe(document.body, { childList: true, subtree: true });
    find();
    window.addEventListener("resize", watch);
    return () => {
      top?.disconnect();
      reach.disconnect();
      late.disconnect();
      window.removeEventListener("resize", watch);
    };
  }, []);

  useEffect(() => {
    if (!shown) setMenu(false);
  }, [shown]);

  useEffect(() => {
    if (!menu) return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      toggle.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const visit = (id) => (e) => {
    e.preventDefault();
    setMenu(false);
    onChapter(id);
  };

  return (
    <div className={css.bar} data-shown={shown} data-menu={menu}>
      <a className={css.barName} href="#room" onClick={visit("room")}>{person.name}</a>
      <button ref={toggle} type="button" className={css.menu} aria-expanded={menu} aria-controls="site-links" onClick={() => setMenu((m) => !m)}>
        {menu ? "Close" : "Menu"}
      </button>
      <nav id="site-links" aria-label="Page">
        {LINKS.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={current === id ? "true" : undefined} onClick={visit(id)}>
            {label}
          </a>
        ))}
      </nav>
    </div>
  );
}
