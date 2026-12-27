import dynamic from "next/dynamic";
import { Nunito } from "next/font/google";

// Dev-only: the page that renders the picture sheets phones are shown
const Capture = dynamic(() => import("@/components/home/phone/Capture"), { ssr: false });

const rounded = Nunito({ subsets: ["latin"], display: "swap" });

export function getStaticProps() {
  if (process.env.NODE_ENV !== "development") return { notFound: true };
  return { props: {} };
}

export default function CapturePage() {
  return (
    <main className={rounded.className}>
      <Capture font={rounded.style.fontFamily} />
    </main>
  );
}
