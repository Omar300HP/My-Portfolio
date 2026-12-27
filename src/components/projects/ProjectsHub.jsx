import Link from "next/link";
import { person } from "@/content/portfolio";
import { rounded } from "./army-clash/font";
import { ARMY_COLORS, PAINT } from "./army-clash/ui-data";

// The Projects hub: one flagship card today, built to grow. Same paint and type
// as the homepage and the game.

const BULLETS = [
  "Deterministic engine — same armies + same seed replay the exact same battle",
  "Counter-triangle combat, morale & rout — composition genuinely matters",
  "Cinematic camera director with slow-mo climax — or grab the camera yourself",
  "Round loop — your surviving veterans carry forward into the next fight",
];

const TAGS = [
  "Three.js",
  "Instanced rendering",
  "Agent simulation",
  "Seeded determinism",
  "Spatial hashing",
];

const TILES = [
  { value: "600", color: ARMY_COLORS.A, caption: ["AUTONOMOUS AGENTS", "MAX PER BATTLE"] },
  { value: "60", unit: "fps", color: PAINT.ink, caption: ["FIXED-TIMESTEP SIM", "INSTANCED DRAW"] },
  { value: "4", color: ARMY_COLORS.B, caption: ["UNIT TYPES IN A", "COUNTER TRIANGLE"] },
  { value: "1:1", color: PAINT.ink, caption: ["SEEDED REPLAY", "DETERMINISM"] },
];

export default function ProjectsHub() {
  return (
    <div
      className={rounded.className}
      style={{
        background: PAINT.marigold,
        color: PAINT.ink,
        minHeight: "100vh",
        WebkitFontSmoothing: "antialiased",
        position: "relative",
        // clip, not hidden: hidden makes a scroll container and the nav stops sticking
        overflowX: "clip",
      }}
    >
      <HubNav />

      <main
        style={{
          position: "relative",
          maxWidth: 1200,
          margin: "0 auto",
          padding: "clamp(28px,4.5vw,56px) 26px 80px",
        }}
      >
        <div style={{ fontSize: "1.05rem", fontWeight: 700, marginBottom: 6 }}>
          Projects — interactive artifacts
        </div>
        <h1
          style={{
            fontSize: "clamp(2.5rem,6vw,4.6rem)",
            fontWeight: 900,
            letterSpacing: "-0.035em",
            lineHeight: 1.02,
            margin: "0 0 14px",
          }}
        >
          Built pieces, not bullet points.
        </h1>
        <p
          style={{
            fontSize: "1.15rem",
            fontWeight: 600,
            lineHeight: 1.55,
            maxWidth: "36em",
            margin: "0 0 36px",
          }}
        >
          Real systems you can run in the browser — each one an argument that I build
          software, not slides about software.
        </p>

        <FlagshipCard />

        <p style={{ fontSize: "0.95rem", fontWeight: 800, margin: "34px 4px 0" }}>
          MORE ARTIFACTS IN PROGRESS — THIS HUB IS BUILT TO GROW.
        </p>
      </main>

      <footer
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "0 26px 44px",
          display: "flex",
          flexWrap: "wrap",
          gap: 12,
          justifyContent: "space-between",
          fontSize: "0.95rem",
          fontWeight: 700,
        }}
      >
        <span>© 2026 {person.name}</span>
        <Link href="/" className="ac-text-link ac-foot-link" style={{ color: PAINT.ink, textDecoration: "none" }}>
          ← Back to portfolio
        </Link>
      </footer>
    </div>
  );
}

function HubNav() {
  return (
    <nav style={{ position: "sticky", top: 0, zIndex: 50, background: PAINT.marigold }}>
      <div
        className="ac-nav-row"
        style={{
          maxWidth: 1200,
          margin: "0 auto",
          padding: "16px 26px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px 18px",
        }}
      >
        <Link
          href="/"
          className="ac-text-link ac-nav-name"
          style={{
            textDecoration: "none",
            color: PAINT.ink,
            fontWeight: 900,
            letterSpacing: "-0.02em",
            fontSize: "1.5rem",
          }}
        >
          {person.name}
        </Link>
        <div
          className="ac-nav-pills"
          style={{
            display: "flex",
            alignItems: "center",
            padding: 5,
            borderRadius: 999,
            background: PAINT.cream,
            fontSize: "0.98rem",
            fontWeight: 800,
          }}
        >
          <Link
            href="/"
            className="ac-text-link"
            style={{ textDecoration: "none", color: PAINT.ink, padding: "9px 18px", borderRadius: 999 }}
          >
            <span className="ac-nav-arrow" aria-hidden>
              ←{" "}
            </span>
            Portfolio
          </Link>
          <Link
            href="/#contact"
            className="ac-primary"
            style={{
              textDecoration: "none",
              color: PAINT.paper,
              padding: "9px 20px",
              borderRadius: 999,
              background: ARMY_COLORS.B,
              transition: ".2s",
            }}
          >
            Let&apos;s talk
          </Link>
        </div>
      </div>
    </nav>
  );
}

function FlagshipCard() {
  return (
    <Link
      href="/projects/army-clash"
      className="ac-card"
      style={{
        textDecoration: "none",
        color: "inherit",
        display: "block",
        overflow: "hidden",
        background: PAINT.paper,
        borderRadius: 36,
        boxShadow: "0 6px 0 rgba(27,33,80,0.24), 0 34px 60px -34px rgba(27,33,80,0.55)",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap" }}>
        {/* Narrative */}
        <div style={{ flex: "1 1 420px", minWidth: "min(100%,340px)", padding: "clamp(24px,3.6vw,48px)" }}>
          <div
            style={{ display: "flex", alignItems: "center", gap: "8px 12px", flexWrap: "wrap", marginBottom: 14 }}
          >
            <span
              style={{
                fontSize: "0.88rem",
                fontWeight: 800,
                color: PAINT.paper,
                background: ARMY_COLORS.A,
                padding: "5px 14px",
                borderRadius: 999,
              }}
            >
              Project 01 — Flagship
            </span>
            <span style={{ fontSize: "0.92rem", fontWeight: 700, color: PAINT.muted }}>
              2026 · Playable in browser
            </span>
          </div>
          <h2
            style={{
              fontSize: "clamp(2.3rem,4.4vw,3.5rem)",
              fontWeight: 900,
              letterSpacing: "-0.03em",
              lineHeight: 1.05,
              margin: "0 0 12px",
            }}
          >
            Army Clash
          </h2>
          <p
            style={{
              fontWeight: 600,
              lineHeight: 1.6,
              fontSize: "1.06rem",
              margin: "0 0 20px",
              maxWidth: "34em",
            }}
          >
            A real-time, agent-based battle simulation. Compose two armies from four unit
            types, press start, and watch a directed cinematic as hundreds of autonomous
            agents fight it out — the winner{" "}
            <em style={{ fontStyle: "normal", fontWeight: 900 }}>emerges</em> from the
            simulation, it isn&apos;t scripted.
          </p>
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: "0 0 24px",
              display: "flex",
              flexDirection: "column",
              gap: 9,
            }}
          >
            {BULLETS.map((b) => (
              <li key={b} style={{ display: "flex", gap: 10, fontSize: "0.98rem", fontWeight: 600, lineHeight: 1.45 }}>
                <span aria-hidden style={{ color: ARMY_COLORS.B }}>
                  ▸
                </span>
                {b}
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginBottom: 28 }}>
            {TAGS.map((tag) => (
              <span
                key={tag}
                style={{
                  fontSize: "0.86rem",
                  fontWeight: 700,
                  padding: "5px 13px",
                  borderRadius: 999,
                  background: PAINT.cream,
                }}
              >
                {tag}
              </span>
            ))}
          </div>
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 9,
              background: PAINT.marigold,
              fontWeight: 900,
              fontSize: "1.12rem",
              padding: "14px 28px",
              borderRadius: 999,
              boxShadow: "0 5px 0 #b76f00",
            }}
          >
            ▶ Launch Army Clash
          </span>
        </div>

        {/* Telemetry panel */}
        <div
          style={{
            flex: "1 1 340px",
            minWidth: "min(100%,300px)",
            background: ARMY_COLORS.A,
            color: PAINT.paper,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            padding: "clamp(24px,3vw,44px)",
            gap: 14,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 9, fontSize: "0.95rem", fontWeight: 800 }}>
            <span
              className="animate-pf-pulse"
              style={{ width: 10, height: 10, borderRadius: "50%", background: PAINT.marigold }}
            />
            LIVE TELEMETRY
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {TILES.map((tile) => (
              <div
                key={tile.caption[0]}
                style={{ borderRadius: 22, padding: "14px 16px 16px", background: PAINT.paper, color: PAINT.ink }}
              >
                <div
                  style={{
                    fontSize: "2.4rem",
                    lineHeight: 1.1,
                    fontWeight: 900,
                    color: tile.color,
                    letterSpacing: "-0.03em",
                  }}
                >
                  {tile.value}
                  {tile.unit && <span style={{ fontSize: "0.5em" }}>{tile.unit}</span>}
                </div>
                <div style={{ fontSize: "0.74rem", fontWeight: 700, lineHeight: 1.4, marginTop: 4, color: PAINT.muted }}>
                  {tile.caption[0]}
                  <br />
                  {tile.caption[1]}
                </div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: "0.9rem", fontWeight: 700, lineHeight: 1.6 }}>
            CAV ▸ SWORD &amp; ARCHER · SPEAR ▸ CAV
            <br />
            ARCHER ▸ all at range · melee ▸ ARCHER
          </div>
        </div>
      </div>
    </Link>
  );
}
