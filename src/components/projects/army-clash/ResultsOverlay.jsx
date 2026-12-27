import { ARMY_COLORS, PAINT, PLATE } from "./ui-data";

// Battle resolved: winner banner, the FIELDED / SURVIVORS / VETERAN CORE
// table, and the three ways onward — next Round, replay the seed, restart.
export default function ResultsOverlay({ result, onNextRound, onReplay, onRestart }) {
  const color = ARMY_COLORS[result.winner];

  return (
    <div
      className="ac-results"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 25,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "12px 0",
        background: "rgba(27,33,80,0.38)",
        pointerEvents: "auto",
      }}
    >
      <div
        className="ac-result"
        style={{
          ...PLATE,
          width: "min(560px,92vw)",
          borderRadius: 30,
          padding: "0 clamp(20px,5vw,32px) clamp(20px,5vw,30px)",
          // A short screen scrolls inside the card, so the buttons stay reachable
          maxHeight: "100%",
          overflowX: "hidden",
          overflowY: "auto",
          overscrollBehavior: "contain",
        }}
      >
        {/* The winner's colours across the top of the card */}
        <div
          aria-hidden
          className="ac-stripe"
          style={{
            height: 26,
            margin: "0 calc(-1 * clamp(20px,5vw,32px)) 24px",
            background: `repeating-linear-gradient(90deg,${color} 0 34px,${PAINT.cream} 34px 68px)`,
          }}
        />
        <div style={{ fontSize: "0.88rem", fontWeight: 700, color: PAINT.muted, marginBottom: 6 }}>
          BATTLE RESOLVED — SEED {result.seed}
        </div>
        <div
          className="ac-winner"
          style={{
            fontSize: "clamp(2.4rem,9vw,3.6rem)",
            fontWeight: 900,
            letterSpacing: "-0.02em",
            color,
            lineHeight: 1,
          }}
        >
          ARMY {result.winner} WINS
        </div>
        <div
          className="ac-summary"
          style={{
            fontSize: "1rem",
            fontWeight: 600,
            color: PAINT.ink,
            margin: "10px 0 20px",
          }}
        >
          Army {result.loser} routed at {result.clock} · {result.survivors} of{" "}
          {result.fielded} veterans stand
        </div>

        <div
          className="ac-table"
          style={{
            background: PAINT.cream,
            borderRadius: 18,
            overflow: "hidden",
            marginBottom: 22,
          }}
        >
          {result.rows.map((row, i) => (
            <div
              key={row.label}
              style={{
                display: "grid",
                gridTemplateColumns: "1.2fr 1fr 1fr",
                gap: 8,
                padding: "11px 16px",
                borderTop: i ? `1px solid ${PAINT.line}` : "none",
                fontSize: "0.92rem",
                fontWeight: 800,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <span style={{ color: PAINT.muted }}>{row.label}</span>
              <span style={{ color: ARMY_COLORS.A, textAlign: "right" }}>{row.a}</span>
              <span style={{ color: ARMY_COLORS.B, textAlign: "right" }}>{row.b}</span>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            type="button"
            onClick={onNextRound}
            className="ac-primary"
            style={{
              flex: "1 1 auto",
              border: "none",
              background: PAINT.marigold,
              color: PAINT.ink,
              boxShadow: "0 4px 0 #b76f00",
              fontFamily: "inherit",
              fontWeight: 900,
              fontSize: "1rem",
              padding: "13px 22px",
              borderRadius: 999,
              cursor: "pointer",
              transition: ".2s",
            }}
          >
            NEXT ROUND — KEEP VETERANS
          </button>
          <button type="button" onClick={onReplay} className="ac-ghost" style={ghostStyle}>
            REPLAY SEED
          </button>
          <button type="button" onClick={onRestart} className="ac-ghost" style={ghostStyle}>
            RESTART
          </button>
        </div>
      </div>
    </div>
  );
}

const ghostStyle = {
  flex: "1 1 auto",
  border: "none",
  background: PAINT.cream,
  color: PAINT.ink,
  fontFamily: "inherit",
  fontSize: "0.92rem",
  fontWeight: 800,
  padding: "13px 20px",
  borderRadius: 999,
  cursor: "pointer",
  transition: ".2s",
};
