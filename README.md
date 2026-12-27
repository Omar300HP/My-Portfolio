<div align="center">

# Omar AbdelHalim

**Senior Full-Stack Engineer** at Omnix, UAE &nbsp;·&nbsp; AI, 3D and full-stack

**I build AI, 3D and full-stack products.** More than five years of 3D and AI
software for dentistry at 3sixty and Atomica AI, and logistics work that saved
six figures. Plus a personal one, built in the open:
**[Army Clash](#army-clash)** — a real-time battle simulation that holds 60fps in
a browser tab.

[**▶&nbsp; Live site**](https://portfolio.omar-js-script.com) &nbsp;·&nbsp; [**Résumé (PDF)**](https://portfolio.omar-js-script.com/cv.pdf) &nbsp;·&nbsp; [**LinkedIn**](https://www.linkedin.com/in/omar-abdel-halim-452b821a5/) &nbsp;·&nbsp; [**Email**](mailto:omar.essam.se@gmail.com)

![Next.js 13](https://img.shields.io/badge/Next.js-13-1b2150?style=flat-square&logo=nextdotjs&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-1b2150?style=flat-square&logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-r185-1b2150?style=flat-square&logo=threedotjs&logoColor=white)
![Tailwind](https://img.shields.io/badge/Tailwind-3-1b2150?style=flat-square&logo=tailwindcss&logoColor=38BDF8)
![tests 13 passing](https://img.shields.io/badge/tests-13_passing-f9a91c?style=flat-square&logo=vitest&logoColor=white&labelColor=1b2150)

<sub>[Highlights](#highlights) &nbsp;·&nbsp; [Army Clash](#army-clash) &nbsp;·&nbsp; [Under the hood](#under-the-hood) &nbsp;·&nbsp; [Run it locally](#run-it-locally)</sub>

</div>

[![Omar AbdelHalim — portfolio home page: a 3D workshop room on a marigold ground](docs/assets/hero.png)](https://portfolio.omar-js-script.com)

> This repo builds the site above. It's a Next.js home page built around a 3D
> workshop room, **plus** a `/projects`
> area for interactive pieces — the first of which, **Army Clash**, is a real-time
> agent-based battle simulation. If you're here to skim, the highlights are next;
> if you're here to read code, jump to [Under the hood](#under-the-hood).

---

## Highlights

I'm a mechanical engineer turned software engineer. That instinct for breaking
big systems into clean, tolerant parts is how I approach software today — and why
the interesting work usually ends up in the browser's graphics stack.

|  |  |
|---|---|
| **5+ yrs** | building 3D and AI software for dentistry at 3sixty and Atomica AI |
| **$100K/yr** | licensing eliminated — a legacy NetSuite system rebuilt as a custom React portal |
| **3D, in-browser** | patient-scan viewer and margin line editor — view, manipulate &amp; edit (Three.js · WebGL) |
| **5.0s → 2.8s** | logistics dashboards made snappier — a 45% lighter bundle, faster loads |

**Where I've done it**

- **Omnix** — *Senior Full-Stack Engineer, November 2026 to now (UAE).* Just joined.
- **Atomica AI** — *Senior Software Developer, July 2024 – November 2026 (Atlanta, remote).* Worked across front end and back end on an AI dental design product: the in-browser 3D module and margin line editor, the Next.js + TypeScript migration, admin &amp; billing for multi-tier subscriptions, and a HIPAA-compliant file pipeline.
- **3sixty** (formerly 360Imaging) — *Software Developer, July 2021 – July 2024 (Atlanta, remote).* Replaced NetSuite with a custom React portal (**$100K/yr** saved) and rebuilt the logistics dashboards: a 45% smaller bundle, and pages that load in 2.8 seconds instead of 5.
- **SWISO** — *Software Developer, December 2019 – July 2021 (Alexandria).* Web and mobile products for government and private clients, including a dynamic form engine used by the Saudi Ministry of Health and the real-time judging UI for an international Quran competition.

<div align="center"><sub><a href="https://portfolio.omar-js-script.com">See the full story, with live links, on the site&nbsp;↗</a></sub></div>

---

## Army Clash

*The flagship project — a self-contained game that lives at [`/projects/army-clash`](https://portfolio.omar-js-script.com/projects/army-clash).*

Compose two medieval armies from four counter-based unit types, hit **start**, and
watch an agent-based battle play out under a directed cinematic camera. Every unit
seeks, closes with, and fights on its own — there's no aggregate formula deciding
the outcome. It's a sandbox for *"what beats what."*

[![Army Clash — a cavalry charge meets an archer line, then a slow-motion climax](docs/assets/army-clash.gif)](https://portfolio.omar-js-script.com/projects/army-clash)

<div align="center"><sub>Cavalry rush vs. archers: deploy → charge → clash → slow-motion climax → rout. Real-time, deterministic, rendered live.</sub></div>

**Why it's worth reading the code:**

- **Headless, deterministic engine.** All the combat logic lives in [`src/lib/army-clash/`](src/lib/army-clash) as pure domain code — **zero** React, Three.js, or DOM. It's a Structure-of-Arrays sim over typed arrays with a spatial-hash grid for neighbour lookups ([`world.js`](src/lib/army-clash/world.js), [`grid.js`](src/lib/army-clash/grid.js)), so hundreds of agents update each tick without an O(n²) scan. Same seed → the same battle, every time.
- **One clean seam.** The whole engine is consumed through a single [`index.js`](src/lib/army-clash/index.js) interface; the 3D layer only ever *reads* simulation state and draws it. Swap the renderer, keep the game.
- **Fully unit-tested.** A Vitest suite (**13 passing**) pins the rules that are easy to break — morale, routing, type counters, and healed survivors carrying into the next round.
- **Cheap to render.** Each unit type is a painted toy soldier modelled in code, merged into one geometry and drawn with instancing — every unit on the field is just **8 instanced draw calls**, plus the same again for shadows. Legs, blows, bow draws and falls are animated in the vertex shader from simulation state. It holds **60fps at the 300-a-side cap** — there's a live FPS readout in the HUD to check it yourself. ([ADR-0003](docs/adr/0003-stylized-instanced-silhouettes.md), [ADR-0004](docs/adr/0004-painted-toy-soldiers.md))
- **Decisions are written down.** The rendering approach and its trade-offs are recorded as [ADRs](docs/adr/); the domain vocabulary (*Army, Unit, Morale, Rout, Cinematic…*) is defined once in [`CONTEXT.md`](CONTEXT.md).

<div align="center">

[![The Army Clash setup screen — compose two armies from four unit types](docs/assets/army-clash-setup.png)](https://portfolio.omar-js-script.com/projects/army-clash)

<sub>Compose each army from Swordsmen, Spearmen, Foot Archers and Cavalry — a rock-paper-scissors of counters — then start the battle.</sub>

</div>

---

## Under the hood

**Stack** — Next.js 13 (Pages Router) · React 18 · JavaScript / JSX · CSS Modules
and Tailwind CSS · Three.js +
[`@react-three/fiber`](https://github.com/pmndrs/react-three-fiber) · Nunito via
`next/font` · Vitest · deployed on **AWS Amplify** (SSR).

The home page opens on a 3D workshop room whose stations lead to the chapters
below it: the dental work, the full-stack machine, the projects, and the work
history and contact details. The words are rendered on the server and three.js
arrives after them, so first-load JS is about 95 kB. Facts about jobs, projects
and skills live in [`portfolio.js`](src/content/portfolio.js), the single source
of truth for the content. Everything under `/projects` is a self-contained piece —
Army Clash's split between a *pure engine* and a *render/UI layer* is the pattern
the whole area follows.

```
src/
├─ components/
│  ├─ home/               Home page: room, dental, machine, projects, closing, loading, scan
│  ├─ Seo.jsx             Home page SEO tags and structured data
│  └─ projects/
│     ├─ ProjectsHub.jsx  The /projects index
│     └─ army-clash/      Army Clash: BattleCanvas, toy-soldier units, scenery, HUD, overlays
├─ content/portfolio.js   Jobs, projects, skills and contact details
├─ lib/army-clash/        ★ Headless deterministic engine — pure logic, Vitest-tested
├─ pages/                 Next.js file-based routes (/, /projects, /projects/army-clash)
└─ styles/
docs/adr/                 Architecture decision records
CONTEXT.md                Domain glossary (the ubiquitous language)
openspec/                 Spec-driven change proposals
```

More context: [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`docs/adr/`](docs/adr/) · [`CONTEXT.md`](CONTEXT.md)

---

## Run it locally

**Prerequisites** — [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io)
(enable [Corepack](https://nodejs.org/api/corepack.html) to use the version pinned
in `package.json`).

```bash
corepack enable          # picks up pnpm@10 from package.json
pnpm install
pnpm dev                 # http://localhost:3000
```

```bash
pnpm test                # run the Army Clash engine suite (Vitest)
pnpm build               # production build (SSR; deployed on AWS Amplify)
```

---

<div align="center">

**The site *is* the portfolio — this repo is how it's built.**

[Live site](https://portfolio.omar-js-script.com) &nbsp;·&nbsp; [Résumé](https://portfolio.omar-js-script.com/cv.pdf) &nbsp;·&nbsp; [LinkedIn](https://www.linkedin.com/in/omar-abdel-halim-452b821a5/) &nbsp;·&nbsp; [omar.essam.se@gmail.com](mailto:omar.essam.se@gmail.com)

<sub>© Omar AbdelHalim · Senior Full-Stack Engineer at Omnix, UAE</sub>

</div>
