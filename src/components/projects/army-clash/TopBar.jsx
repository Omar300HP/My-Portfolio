import Link from "next/link";
import { PAINT, PLATE } from "./ui-data";

const chip = {
  fontSize: "0.82rem",
  fontWeight: 700,
  fontVariantNumeric: "tabular-nums",
  whiteSpace: "nowrap",
  color: PAINT.ink,
  padding: "7px 13px",
  borderRadius: 999,
  background: PAINT.paper,
};

const link = {
  pointerEvents: "auto",
  textDecoration: "none",
  whiteSpace: "nowrap",
  color: PAINT.ink,
  background: PAINT.paper,
  borderRadius: 999,
  boxShadow: PLATE.boxShadow,
  fontSize: "0.88rem",
  fontWeight: 800,
  padding: "9px 16px",
  transition: ".2s",
};

export default function TopBar({ seed, roundNum, bridge }) {
  return (
    <>
      <div
        className="ac-bar"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          zIndex: 30,
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "14px 20px",
          pointerEvents: "none",
        }}
      >
        <Link
          href="/projects"
          className="ac-link"
          style={link}
        >
          ← PROJECTS
        </Link>
        <Link
          href="/"
          className="ac-link ac-wide"
          style={link}
        >
          PORTFOLIO
        </Link>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          <span className="ac-wide" style={chip}>SEED {seed}</span>
          <span
            className="ac-fps"
            style={chip}
            ref={(el) => {
              bridge.fps = el;
            }}
          >
            — FPS
          </span>
        </div>
      </div>

      <div
        className="ac-title"
        style={{
          ...PLATE,
          borderRadius: "0 0 22px 22px",
          padding: "8px 26px 9px",
          whiteSpace: "nowrap",
          position: "absolute",
          top: 0,
          left: "50%",
          transform: "translateX(-50%)",
          zIndex: 29,
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        <div className="ac-wide" style={{ fontSize: "0.72rem", fontWeight: 700, color: PAINT.muted }}>
          REAL-TIME AGENT SIMULATION
        </div>
        <div
          style={{
            fontWeight: 900,
            letterSpacing: "-0.01em",
            lineHeight: 1.15,
            fontSize: "1.35rem",
          }}
        >
          ARMY CLASH
          {roundNum > 1 && (
            <span
              className="ac-round"
              style={{
                background: PAINT.marigold,
                borderRadius: 999,
                fontSize: "0.76rem",
                fontWeight: 800,
                verticalAlign: "middle",
                marginLeft: 10,
                padding: "3px 10px",
              }}
            >
              ROUND {roundNum}
            </span>
          )}
        </div>
      </div>
    </>
  );
}
