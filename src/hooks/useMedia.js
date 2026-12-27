import { useEffect, useState } from "react";

/** False on the server and on the first client render, so the two always agree. */
export function useMedia(query) {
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
