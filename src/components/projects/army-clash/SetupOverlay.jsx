import { useState } from "react";
import { ARMY_COLORS, PAINT, PLATE, PRESETS, UNIT_META, UNIT_ORDER, totalUnits } from "./ui-data";

// The Army composition screen: one HUD panel per Army with a stepper per Unit
// Type, presets, a live unit total, and the big START button between them.
// On phones globals.css turns the row into a bottom sheet (a side sheet when
// held sideways) with one panel at a time, picked by the tabs.
export default function SetupOverlay({
  cfgA,
  cfgB,
  roundNum,
  vetSide,
  toast,
  disabled,
  onAdjust,
  onPreset,
  onStart,
}) {
  // After a Round the veterans are set; the other side is the one left to compose
  const [tab, setTab] = useState(vetSide === "A" ? "B" : "A");

  return (
    <div
      className="ac-setup"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 20,
        display: "flex",
        flexDirection: "column",
        pointerEvents: "none",
        overflowY: "auto",
        overflowX: "hidden",
      }}
    >
      <div className="ac-setup-space" style={{ flex: "1 0 auto", minHeight: 96 }} />
      <div
        className="ac-sheet"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 14,
          padding: "0 20px",
          flexWrap: "wrap",
        }}
      >
        <div className="ac-tabs" role="group" aria-label="Army to edit">
          {[["A", cfgA], ["B", cfgB]].map(([army, cfg]) => (
            <button
              key={army}
              type="button"
              className="ac-tab"
              style={{ "--army-color": ARMY_COLORS[army] }}
              aria-pressed={tab === army}
              aria-controls={`ac-army-${army}`}
              onClick={() => setTab(army)}
            >
              Army {army} · {totalUnits(cfg)}
            </button>
          ))}
        </div>

        <ArmyPanel
          army="A"
          shown={tab === "A"}
          cfg={cfgA}
          roundNum={roundNum}
          vetSide={vetSide}
          onAdjust={onAdjust}
          onPreset={onPreset}
        />

        <div
          className="ac-launch"
          style={{
            pointerEvents: "auto",
            flex: "0 0 auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 12,
            paddingBottom: 6,
          }}
        >
          {toast && (
            <div
              className="ac-toast"
              style={{
                fontSize: "0.86rem",
                fontWeight: 800,
                color: PAINT.paper,
                background: PAINT.ink,
                borderRadius: 999,
                padding: "8px 16px",
              }}
            >
              {toast}
            </div>
          )}
          <button
            type="button"
            onClick={onStart}
            disabled={disabled}
            className="ac-start"
            style={{
              border: "none",
              background: PAINT.marigold,
              color: PAINT.ink,
              fontFamily: "inherit",
              fontWeight: 900,
              fontSize: "1.25rem",
              padding: "16px 36px",
              borderRadius: 999,
              opacity: disabled ? 0.5 : undefined,
              cursor: disabled ? "not-allowed" : "pointer",
              boxShadow: "0 5px 0 #b76f00, 0 20px 34px -14px rgba(27,33,80,0.6)",
              transition: ".2s",
            }}
          >
            ▶ START BATTLE
          </button>
          <div
            className="ac-launch-hint"
            style={{
              fontSize: "0.8rem",
              fontWeight: 700,
              color: PAINT.ink,
              background: PAINT.paper,
              borderRadius: 14,
              padding: "7px 14px",
              textAlign: "center",
              lineHeight: 1.5,
            }}
          >
            <CounterRules />
          </div>
        </div>

        <ArmyPanel
          army="B"
          shown={tab === "B"}
          cfg={cfgB}
          roundNum={roundNum}
          vetSide={vetSide}
          onAdjust={onAdjust}
          onPreset={onPreset}
        />
      </div>
      <div className="ac-setup-foot" style={{ height: 18 }} />
    </div>
  );
}

function CounterRules() {
  return (
    <>
      CAV ▸ SWORD &amp; ARCHER · SPEAR ▸ CAV
      <br />
      ARCHER ▸ all at range · melee ▸ ARCHER
    </>
  );
}

function ArmyPanel({ army, shown, cfg, roundNum, vetSide, onAdjust, onPreset }) {
  const color = ARMY_COLORS[army];

  return (
    <div
      id={`ac-army-${army}`}
      className="ac-army"
      data-shown={shown}
      style={{
        pointerEvents: "auto",
        flex: "0 1 440px",
        minWidth: "min(100%,330px)",
        ...PLATE,
        borderRadius: 24,
        overflow: "hidden",
        padding: "0 18px 16px",
      }}
    >
      <div
        className="ac-army-head"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          margin: "0 -18px 4px",
          padding: "10px 18px",
          background: color,
          color: PAINT.paper,
        }}
      >
        <span style={{ fontWeight: 900, fontSize: "1.1rem", letterSpacing: "0.01em" }}>
          ARMY {army}
        </span>
        <span
          style={{
            marginLeft: "auto",
            fontSize: "0.84rem",
            fontWeight: 800,
            fontVariantNumeric: "tabular-nums",
            color: PAINT.ink,
            background: PAINT.cream,
            borderRadius: 999,
            padding: "3px 12px",
          }}
        >
          {totalUnits(cfg)} UNITS
        </span>
      </div>

      {vetSide === army && (
        <div
          className="ac-veteran"
          style={{
            fontSize: "0.8rem",
            fontWeight: 800,
            color,
            margin: "8px 0 6px",
          }}
        >
          ★ VETERANS OF ROUND {roundNum - 1} — HEALED, YOURS TO REINFORCE
        </div>
      )}

      {UNIT_ORDER.map((type) => (
        <UnitRow key={type} army={army} type={type} count={cfg[type]} color={color} onAdjust={onAdjust} />
      ))}

      <div className="ac-presets" style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
        {PRESETS.map(([name, presetCfg]) => (
          <button
            key={name}
            type="button"
            onClick={() => onPreset(army, presetCfg)}
            className="ac-preset"
            style={{
              "--army-color": color,
              border: "none",
              background: PAINT.cream,
              color: PAINT.ink,
              borderRadius: 999,
              padding: "6px 12px",
              fontFamily: "inherit",
              fontSize: "0.76rem",
              fontWeight: 800,
              cursor: "pointer",
              transition: ".15s",
            }}
          >
            {name}
          </button>
        ))}
      </div>

      <p className="ac-counters">
        <CounterRules />
      </p>
    </div>
  );
}

function UnitRow({ army, type, count, color, onAdjust }) {
  const meta = UNIT_META[type];
  const btn = (label, delta, wide) => (
    <button
      type="button"
      onClick={() => onAdjust(army, type, delta)}
      className={wide ? "ac-step ac-step-wide" : "ac-step"}
      style={{
        "--army-color": color,
        width: wide ? 34 : 28,
        height: 30,
        padding: 0,
        border: "none",
        background: PAINT.cream,
        color: PAINT.ink,
        borderRadius: 10,
        fontFamily: "inherit",
        fontWeight: 800,
        fontSize: wide ? "0.76rem" : "0.95rem",
        cursor: "pointer",
        transition: ".15s",
      }}
    >
      {label}
    </button>
  );

  return (
    <div
      className="ac-unit"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "7px 0",
        borderBottom: `1px solid ${PAINT.line}`,
      }}
    >
      <span
        className="ac-glyph"
        style={{
          width: 34,
          height: 34,
          flexShrink: 0,
          display: "grid",
          placeItems: "center",
          borderRadius: 11,
          fontSize: "0.82rem",
          fontWeight: 900,
          color: PAINT.paper,
          background: color,
        }}
      >
        {meta.glyph}
      </span>
      <span className="ac-unit-name" style={{ flex: 1, minWidth: 0 }}>
        <span
          className="ac-unit-label"
          style={{ display: "block", fontSize: "0.96rem", lineHeight: 1.25, fontWeight: 800 }}
        >
          {meta.label}
        </span>
        <span
          className="ac-unit-sub"
          style={{
            display: "block",
            fontSize: "0.76rem",
            fontWeight: 600,
            color: PAINT.muted,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {meta.sub}
        </span>
      </span>
      <span className="ac-stepper" style={{ display: "flex", alignItems: "center", gap: 3 }}>
        {btn("-10", -10, true)}
        {btn("-", -1, false)}
        <span
          className="ac-count"
          style={{
            width: 38,
            textAlign: "center",
            fontVariantNumeric: "tabular-nums",
            fontSize: "1.08rem",
            fontWeight: 900,
          }}
        >
          {count}
        </span>
        {btn("+", 1, false)}
        {btn("+10", 10, true)}
      </span>
    </div>
  );
}
