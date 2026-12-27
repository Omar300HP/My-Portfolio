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

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const room = document.getElementById("room");
      setShown(room ? room.getBoundingClientRect().bottom < 90 : true);
      const line = window.innerHeight * 0.4;
      let found = null;
      LINKS.forEach(([id]) => {
        const box = document.getElementById(id)?.getBoundingClientRect();
        if (box && box.top <= line && box.height > 0) found = id;
      });
      setCurrent(found);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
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
