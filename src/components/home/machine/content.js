// The five layers and the work that proves them. Facts come from "@/content/portfolio";
// long points are shortened here, never extended.
import { disciplines, jobs, projects } from "@/content/portfolio";

const job = (id) => jobs.find((j) => j.id === id);
const project = (id) => projects.find((p) => p.id === id);
const discipline = (id) => disciplines.find((d) => d.id === id);
// A job point by a phrase in it, so reordering the content file cannot swap the proof.
const point = (id, phrase) => job(id).points.find((p) => p.includes(phrase));

// The part of a point before a phrase, for points that carry more than this chapter needs.
const before = (text, phrase) => (text && text.includes(phrase) ? `${text.split(phrase)[0]}.` : text);

const full = discipline("fullstack").line;
const proof = (list) => list.filter(([, text]) => text);

export const LAYERS = [
  {
    id: "interface",
    name: "Interface",
    line: full,
    mark: "the interface",
    proof: proof([
      [job("3sixty").company, point("3sixty", "NetSuite")],
      [job("atomica").company, before(point("atomica", "shadcn"), ". Mentored")],
      [project("hudur").name, "A Flutter app that works without a connection or an account."],
    ]),
    callouts: [
      ["React", "tl"],
      ["Next.js", "bl"],
      ["TypeScript", "br"],
    ],
  },
  {
    id: "3d",
    name: "3D",
    line: discipline("3d").line,
    proof: proof([
      [job("atomica").company, before(point("atomica", "patient scans"), ", with no")],
      [job("atomica").company, before(point("atomica", "margin line"), ", with undo")],
      [job("3sixty").company, point("3sixty", "3D viewer")],
    ]),
    callouts: [
      ["Margin line", "tl"],
      ["Three.js", "tr"],
      ["React Three Fiber", "bl"],
    ],
  },
  {
    id: "ai",
    name: "AI",
    line: discipline("ai").line,
    proof: proof([
      [job("atomica").company, point("atomica", "start an AI design")],
      [
        project("receipt-digitizer").name,
        "OCR reads a receipt, a language model matches the items, the owner corrects anything misread.",
      ],
    ]),
    callouts: [
      ["LLM normalisation", "tl"],
      ["OCR pipelines", "tr"],
      ["Human review flows", "br"],
    ],
  },
  {
    id: "api",
    name: "API",
    line: full,
    mark: "the API",
    proof: proof([
      [job("3sixty").company, "Secure sharing between clinics, with large file and folder uploads."],
      [job("atomica").company, point("atomica", "billing dashboard")],
      [project("wodooh").name, project("wodooh").line],
    ]),
    callouts: [
      ["Node.js", "tl"],
      ["AWS", "tr"],
      ["Fastify", "br"],
    ],
  },
  {
    id: "data",
    name: "Data",
    line: full,
    mark: "the database",
    proof: proof([
      [job("3sixty").company, "Patient records and DICOM scans in the case portal."],
      [project("hudur").name, "Sacred texts are checked by hash so they can never be silently altered."],
      [project("receipt-digitizer").name, "Price history builds up by supplier."],
    ]),
    callouts: [
      ["PostgreSQL", "tl"],
      ["PostGIS", "tr"],
      ["MongoDB", "br"],
    ],
  },
];
