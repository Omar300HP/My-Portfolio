import Seo from "@/components/Seo";
import Home from "@/components/home/Home";

export default function Index() {
  return (
    <>
      <Seo />
      <Home />
      {/* Undo the parts of globals.css that would change this page. The extra
          element in each selector makes these win whatever order the sheets load in. */}
      <style jsx global>{`
        html:root {
          scroll-behavior: auto;
          scroll-padding-top: 0;
        }
        html:root,
        html body,
        html #__next {
          overflow-x: visible;
        }
        html body {
          background: #f9a91c;
        }
        html ::selection {
          background: Highlight;
          color: HighlightText;
        }
        html::-webkit-scrollbar,
        html *::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        html::-webkit-scrollbar-track,
        html *::-webkit-scrollbar-track {
          background: #fff1d8;
        }
        html::-webkit-scrollbar-thumb,
        html *::-webkit-scrollbar-thumb {
          background: #1b2150;
          border-radius: 3px;
        }
        html::-webkit-scrollbar-thumb:hover,
        html *::-webkit-scrollbar-thumb:hover {
          background: #1f45c9;
        }
      `}</style>
    </>
  );
}
