// Single source of truth for portfolio content.
// Every claim here comes from the live site, the CV, the project repos, or Omar directly.
// Fields set to null are unknown: render nothing for them, never a placeholder or a guess.

export const person = {
  name: "Omar AbdelHalim",
  role: "Senior Full-Stack Engineer",
  now: "Omnix, UAE",
  headline: "I build AI, 3D and full-stack products.",
  intro:
    "Mechanical engineer turned software engineer. I spent more than five years at 3sixty and Atomica AI building 3D and AI software for dentistry, and I now work at Omnix in the UAE.",
  email: "omar.essam.se@gmail.com",
  phone: "+20 127 621 0449",
  phoneHref: "tel:+201276210449",
  github: "https://github.com/Omar300HP",
  linkedin: "https://www.linkedin.com/in/omar-abdel-halim-452b821a5/",
  cv: "/cv.pdf",
  languages: ["Arabic", "English (IELTS 8)", "French (TCF Canada B2)"],
};

export const disciplines = [
  {
    id: "ai",
    name: "AI",
    line: "Products where a model does the tedious part and a person stays in control.",
    proof: ["atomica", "receipt-digitizer"],
    tools: ["OCR pipelines", "LLM normalisation", "Human review flows"],
  },
  {
    id: "3d",
    name: "3D",
    line: "Real-time 3D in the browser: viewers, editors and tools people work in every day.",
    proof: ["atomica", "3sixty", "army-clash"],
    tools: ["Three.js", "React Three Fiber", "WebGL", "GLSL"],
  },
  {
    id: "fullstack",
    name: "Full-stack",
    line: "From the interface to the API to the database, web and mobile.",
    proof: ["hudur", "receipt-digitizer", "wodooh"],
    tools: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Flutter", "AWS"],
  },
];

export const jobs = [
  {
    id: "omnix",
    company: "Omnix",
    place: "UAE",
    title: "Senior Full-Stack Engineer",
    period: "November 2026 to now",
    summary: "Just joined.",
    points: [],
    stack: [],
  },
  {
    id: "atomica",
    flagship: true,
    company: "Atomica AI",
    place: "Atlanta, remote",
    title: "Senior Software Developer",
    period: "July 2024 to November 2026",
    summary: "An AI dental design product: clinics send 3D scans in and get designs back. I worked across the front end and the back end.",
    points: [
      "Built the 3D module where dentists view, manipulate and edit patient scans in the browser, with no desktop software.",
      "Built the margin line editor: dentists place and move control points directly on a 3D jaw model, with undo and redo.",
      "Built the steps that start an AI design, from jaw scan upload and tooth selection to the design parameters.",
      "Built the admin and billing dashboard for multi-tier subscriptions, and a HIPAA-compliant file pipeline.",
      "Led the front end's move to Next.js and TypeScript, and later from Ant Design to shadcn. Mentored junior engineers.",
    ],
    metrics: [],
    links: [
      { label: "atomica.ai", href: "https://atomica.ai/" },
      { label: "Case Cloud", href: "https://my.atomica.ai/login" },
    ],
    stack: ["Next.js", "React", "TypeScript", "Three.js", "React Three Fiber", "Redux Toolkit", "Node.js", "MongoDB", "AWS"],
  },
  {
    id: "3sixty",
    flagship: true,
    company: "3sixty",
    formerly: "360Imaging",
    place: "Atlanta, remote",
    title: "Software Developer",
    period: "July 2021 to July 2024",
    summary: "HIPAA-compliant web portals for a 3D digital implantology company.",
    points: [
      "Led the move from NetSuite to a custom React portal, saving $100,000 a year in licence fees.",
      "Rebuilt the logistics dashboards: a 45% smaller bundle, and pages that load in 2.8 seconds instead of 5.",
      "Built the case portal: patient records, large file and folder uploads, DICOM scans and secure sharing between clinics.",
      "Built its first version of a 3D viewer and editor for STL and PLY models in the browser.",
      "Standardised ESLint, Prettier and Storybook across the team, which cut pull request review time by 20%.",
    ],
    metrics: [
      { value: "$100K", label: "saved every year in licence fees" },
      { value: "2.8 s", label: "page load, down from 5 s" },
      { value: "45%", label: "smaller bundle" },
    ],
    links: [
      { label: "3sixtydental.com", href: "https://3sixtydental.com/" },
      { label: "360courier.net", href: "https://360courier.net/" },
    ],
    stack: ["React", "Next.js", "Redux", "Three.js", "Node.js", "AWS"],
  },
  {
    id: "swiso",
    company: "SWISO",
    place: "Alexandria, Egypt",
    title: "Software Developer",
    period: "December 2019 to July 2021",
    summary: "Web and mobile products for government and private clients.",
    points: [
      "Wodooh, a dynamic form engine with statistical charts, used by the Saudi Ministry of Health.",
      "The judging interface for the King Abdulaziz International Quran Competition, with real-time scoring.",
      "Sejelli, a school management system for Quran schools, and the Quran-Keys web and mobile app.",
    ],
    links: [{ label: "swisodev.com", href: "https://www.swisodev.com/" }],
    stack: ["React", "Node.js", "Flutter", "React Native"],
  },
];

export const projects = [
  {
    id: "army-clash",
    name: "Army Clash",
    kind: "Own project",
    tags: ["3d"],
    line: "A real-time battle simulation you can play in the browser, with up to 600 units that each think for themselves.",
    detail:
      "Pick two armies from four unit types and watch the battle under a directed camera. The engine is separate from the 3D, fully tested, and replays the same battle from the same seed.",
    stack: ["Three.js", "React Three Fiber", "Instanced rendering", "Vitest"],
    href: "/projects/army-clash",
    cta: "Play Army Clash",
  },
  {
    id: "hudur",
    name: "Hudur",
    kind: "Own product",
    tags: ["fullstack"],
    line: "An offline-first, ad-free prayer companion with local prayer times, mosque schedules and verified adhkar.",
    detail:
      "A Flutter app that works without a connection or an account, a Fastify and PostGIS API, and an admin console for editors. Sacred texts are checked by hash so they can never be silently altered.",
    stack: ["Flutter", "Fastify", "PostgreSQL / PostGIS", "React"],
  },
  {
    id: "receipt-digitizer",
    name: "Receipt Digitizer",
    kind: "Prototype",
    tags: ["ai", "fullstack"],
    line: "Reads handwritten supplier receipts and shows shop owners when prices creep up.",
    detail:
      "Photograph a receipt in English or French. OCR reads it, a language model matches the items, the owner corrects anything misread, and price history builds up by supplier.",
    stack: ["React Native", "React", "Node.js", "Google Cloud Vision", "OpenAI", "PostgreSQL"],
  },
  {
    id: "case-cloud",
    name: "Case management platform",
    kind: "3sixty and Atomica AI",
    tags: ["ai", "3d", "fullstack"],
    line: "Where dental clinics send scans and get AI-assisted designs back.",
    detail:
      "Patient records, heavy scan uploads, a 3D viewer and margin line editor, case sharing, and credits and billing around an AI design service.",
    stack: ["Next.js", "TypeScript", "Three.js", "Node.js", "MongoDB", "AWS"],
  },
  {
    id: "wodooh",
    name: "Wodooh",
    kind: "SWISO",
    tags: ["fullstack"],
    line: "A form engine used by the Saudi Ministry of Health and other government entities.",
    detail: "Teams build their own forms, collect data from different entities and read the results as interactive charts.",
    stack: ["React", "Node.js", "Chart.js"],
  },
  {
    id: "quran-competition",
    name: "Quran competition judging system",
    kind: "SWISO",
    tags: ["fullstack"],
    line: "Judges score contestants in real time at the King Abdulaziz International Quran Competition.",
    detail: null,
    stack: ["HTML", "CSS", "JavaScript"],
    href: "https://cq.moia.gov.sa/",
    cta: "Visit cq.moia.gov.sa",
  },
  {
    id: "toybox-smash",
    name: "ToyBox Smash",
    kind: "Made for my daughter",
    tags: ["3d"],
    line: "A Windows game for toddlers: every key they hit pops out a 3D toy, and the keyboard stays locked so they can't leave the game.",
    detail:
      "Written in Rust with its own wgpu renderer. A low-level keyboard hook blocks shortcuts such as Alt+Tab until a parent types the password, and quality steps down by itself on slow PCs.",
    stack: ["Rust", "wgpu", "WGSL", "Win32"],
    href: "https://github.com/Omar300HP/Toybox",
    cta: "Get it on GitHub",
  },
];

export const education = {
  degree: "Bachelor of Mechanical Engineering",
  school: "Alexandria University",
  year: "2018",
};

export const skills = [
  { title: "Front end", items: ["React", "Next.js", "TypeScript", "Redux Toolkit", "Tailwind", "Styled Components", "Figma"] },
  { title: "3D", items: ["Three.js", "React Three Fiber", "WebGL", "GLSL"] },
  { title: "Back end", items: ["Node.js", "Express", "tsoa", "Fastify", "Rust", "Python", "Django", "PostgreSQL", "MongoDB"] },
  { title: "Cloud", items: ["AWS Amplify", "Cognito", "Route 53", "Docker", "Firebase"] },
  { title: "Mobile", items: ["Flutter", "React Native"] },
  { title: "Testing", items: ["Jest", "Vitest", "React Testing Library", "Cypress"] },
];
