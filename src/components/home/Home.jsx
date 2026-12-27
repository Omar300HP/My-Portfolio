import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Nunito } from "next/font/google";
import Hero from "./room/Hero";
import SiteHeader from "./closing/SiteHeader";
import Closing from "./closing/Closing";
import { NoLoaders } from "./loading/Loader";
import css from "./home.module.css";

// Split from the main bundle, but still rendered on the server so every word is in the page source
const DentalChapter = dynamic(() => import("@/components/home/dental/DentalChapter"));
const MachineStory = dynamic(() => import("@/components/home/machine/MachineStory"));
const ProjectScenes = dynamic(() => import("@/components/home/projects/ProjectScenes"));

const rounded = Nunito({ subsets: ["latin"], display: "swap" });

/** False on the server and on the first client render, so the two always agree. */
function useMedia(query) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatch(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return match;
}

export default function Home() {
  const [night, setNight] = useState(false);
  const [stickers, setStickers] = useState(null); // null: not yet, false: no WebGL to draw them with
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  const phone = useMedia("(max-width: 760px)");

  const onStickers = useCallback((next) => setStickers((now) => now || next), []);

  const visit = useCallback(
    (id) => {
      const url = `${window.location.pathname}${window.location.search}${id === "room" ? "" : `#${id}`}`;
      window.history.pushState({ ...window.history.state, url, as: url }, "", url);
      // Wait for an open station panel to fold away, so the target is measured where it ends up
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const target = document.getElementById(id);
          if (!target) return;
          target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
          if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
          target.focus({ preventScroll: true });
        })
      );
    },
    [reduced]
  );

  return (
    <div className={`${css.root} ${rounded.className}`} data-night={night}>
      <NoLoaders />
      <SiteHeader onChapter={visit} />
      <main>
        <Hero
          night={night}
          onNight={() => setNight((n) => !n)}
          reduced={reduced}
          phone={phone}
          font={rounded.style.fontFamily}
          onChapter={visit}
          pictured={Boolean(stickers)}
          onStickers={onStickers}
        />
        <DentalChapter />
        <MachineStory />
        <ProjectScenes />
      </main>
      <Closing stickers={stickers} onChapter={visit} />
    </div>
  );
}
