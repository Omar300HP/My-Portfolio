import { ARMY_COLORS, PAINT, PLATE } from "./ui-data";

// Battle HUD: morale bars + alive counts per Army, the phase/clock/speed
// cluster, and the camera hint / resume-director control. The fast-changing
// values are written directly into the DOM by the frame loop via `bridge`.
export default function BattleHud({ bridge, isManual, onResumeDirector }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 20, pointerEvents: "none" }}>
      <div
        className="ac-hud"
        style={{
          position: "absolute",
          top: 64,
          left: 20,
          right: 20,
          display: "flex",
          justifyContent: "space-between",
          gap: 20,
          alignItems: "flex-start",
          flexWrap: "wrap",
        }}
      >
        {/* Army A */}
        <div className="ac-morale" style={{ ...PLATE, flex: "0 1 320px", padding: "9px 14px 12px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              fontSize: "0.86rem",
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: ARMY_COLORS.A,
              marginBottom: 6,
            }}
          >
            <span>
              ARMY A ·{" "}
              <span
                ref={(el) => {
                  bridge.aliveA = el;
                }}
              >
                0
              </span>
            </span>
            <span className="ac-morale-label" style={{ color: PAINT.muted, fontWeight: 700 }}>MORALE</span>
          </div>
          <div
            style={{
              height: 11,
              borderRadius: 6,
              background: PAINT.line,
              overflow: "hidden",
            }}
          >
            <div
              ref={(el) => {
                bridge.moraleA = el;
              }}
              style={{
                height: "100%",
                width: "100%",
                borderRadius: 6,
                background: ARMY_COLORS.A,
                transition: "width .3s",
              }}
            />
          </div>
        </div>

        {/* Phase / clock / speed */}
        <div
          className="ac-phase"
          style={{
            flex: "0 0 auto",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 5,
          }}
        >
          <span
            ref={(el) => {
              bridge.phase = el;
            }}
            style={{
              fontSize: "0.95rem",
              fontWeight: 900,
              letterSpacing: "0.03em",
              color: PAINT.ink,
              background: PAINT.marigold,
              borderRadius: 999,
              boxShadow: PLATE.boxShadow,
              padding: "7px 20px",
            }}
          >
            DEPLOY
          </span>
          <span
            style={{
              display: "flex",
              gap: 8,
              color: PAINT.ink,
              background: PAINT.paper,
              borderRadius: 999,
              padding: "3px 12px",
              fontSize: "0.82rem",
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span
              ref={(el) => {
                bridge.clock = el;
              }}
            >
              0:00
            </span>
            <span
              ref={(el) => {
                bridge.speed = el;
              }}
            >
              1.0×
            </span>
          </span>
        </div>

        {/* Army B */}
        <div className="ac-morale" style={{ ...PLATE, flex: "0 1 320px", padding: "9px 14px 12px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              fontSize: "0.86rem",
              fontWeight: 800,
              fontVariantNumeric: "tabular-nums",
              color: ARMY_COLORS.B,
              marginBottom: 6,
            }}
          >
            <span className="ac-morale-label" style={{ color: PAINT.muted, fontWeight: 700 }}>MORALE</span>
            <span>
              <span
                ref={(el) => {
                  bridge.aliveB = el;
                }}
              >
                0
              </span>{" "}
              · ARMY B
            </span>
          </div>
          <div
            style={{
              height: 11,
              borderRadius: 6,
              background: PAINT.line,
              overflow: "hidden",
              direction: "rtl",
            }}
          >
            <div
              ref={(el) => {
                bridge.moraleB = el;
              }}
              style={{
                height: "100%",
                width: "100%",
                borderRadius: 6,
                background: ARMY_COLORS.B,
                transition: "width .3s",
              }}
            />
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          bottom: "calc(22px + env(safe-area-inset-bottom))",
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        {isManual ? (
          <button
            type="button"
            onClick={onResumeDirector}
            className="ac-resume"
            style={{
              pointerEvents: "auto",
              border: "none",
              background: PAINT.ink,
              color: PAINT.paper,
              borderRadius: 999,
              boxShadow: PLATE.boxShadow,
              padding: "12px 22px",
              minHeight: 44,
              whiteSpace: "nowrap",
              fontFamily: "inherit",
              fontSize: "0.92rem",
              fontWeight: 800,
              cursor: "pointer",
              transition: ".15s",
            }}
          >
            ⟲ RESUME DIRECTOR
          </button>
        ) : (
          <span
            className="ac-hint"
            style={{
              fontSize: "0.8rem",
              fontWeight: 700,
              textAlign: "center",
              whiteSpace: "nowrap",
              color: PAINT.ink,
              background: PAINT.paper,
              borderRadius: 999,
              padding: "7px 16px",
            }}
          >
            {/* globals.css shows the one that matches the pointer */}
            <span className="ac-hint-fine">DRAG TO TAKE THE CAMERA · SCROLL TO ZOOM</span>
            <span className="ac-hint-touch" style={{ textTransform: "uppercase" }}>
              Drag to orbit, pinch to zoom
            </span>
          </span>
        )}
      </div>
    </div>
  );
}
