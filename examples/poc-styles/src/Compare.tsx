import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { FINAL_HOLD_SECONDS } from "./board";
import { THEME_NAMES, type ThemeName } from "./fx/theme";
import { ThemedBoard } from "./fx/ThemedBoard";
import { THEMES } from "./fx/themes";
import { FPS, PLANS } from "./plans";

const CUT_SECONDS = 1.7;
const GRID_SECONDS = 3.6;
/** How much of each cut replays the end of the drawing before the finished board holds. */
const CUT_REPLAY = 0.65;
const COLUMNS = 3;
const TILE_SCALE = 0.3;
const TILE_GAP = 36;
const ROW_GAP = 96;
const LABEL_FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";

const CUT_FRAMES = Math.round(CUT_SECONDS * FPS);
const GRID_FRAMES = Math.round(GRID_SECONDS * FPS);
export const COMPARE_FRAMES = CUT_FRAMES * THEME_NAMES.length + GRID_FRAMES;

const Chip: React.FC<{ text: string; size: number }> = ({ text, size }) => (
  <div
    style={{
      fontFamily: LABEL_FONT,
      fontSize: size,
      fontWeight: 600,
      color: "#FFFFFF",
      background: "rgba(0, 0, 0, 0.62)",
      padding: `${size * 0.3}px ${size * 0.6}px`,
      borderRadius: size * 0.4,
      letterSpacing: 0.5,
    }}
  >
    {text}
  </div>
);

const Cut: React.FC<{ name: ThemeName; index: number }> = ({ name, index }) => {
  const frame = useCurrentFrame();
  const plan = PLANS[name];
  const drawEnd = plan.endFrame - FINAL_HOLD_SECONDS * FPS;
  const from = drawEnd - CUT_FRAMES * CUT_REPLAY;
  return (
    <AbsoluteFill>
      <ThemedBoard plan={plan} theme={THEMES[name]} frame={Math.min(from + frame, plan.endFrame - 1)} />
      <div style={{ position: "absolute", left: 40, bottom: 36 }}>
        <Chip text={`${index + 1}/${THEME_NAMES.length}  ${THEMES[name].label}`} size={30} />
      </div>
    </AbsoluteFill>
  );
};

const Grid: React.FC = () => {
  const { width, height } = useVideoConfig();
  const tileW = width * TILE_SCALE;
  const tileH = height * TILE_SCALE;
  const rows = Math.ceil(THEME_NAMES.length / COLUMNS);
  const left = (width - COLUMNS * tileW - (COLUMNS - 1) * TILE_GAP) / 2;
  const top = (height - rows * tileH - (rows - 1) * ROW_GAP) / 2 - ROW_GAP / 4;
  return (
    <AbsoluteFill style={{ backgroundColor: "#202124" }}>
      {THEME_NAMES.map((name, i) => {
        const plan = PLANS[name];
        return (
          <div
            key={name}
            style={{
              position: "absolute",
              left: left + (i % COLUMNS) * (tileW + TILE_GAP),
              top: top + Math.floor(i / COLUMNS) * (tileH + ROW_GAP),
              width: tileW,
            }}
          >
            <div style={{ position: "relative", width: tileW, height: tileH, overflow: "hidden", borderRadius: 10 }}>
              <div style={{ position: "absolute", width, height, transform: `scale(${TILE_SCALE})`, transformOrigin: "0 0" }}>
                <ThemedBoard plan={plan} theme={THEMES[name]} frame={plan.endFrame - 1} showNib={false} />
              </div>
            </div>
            <div style={{ marginTop: 14, fontFamily: LABEL_FONT, fontSize: 26, fontWeight: 600, color: "#E8E8E8" }}>
              {`${i + 1}  ${THEMES[name].label}`}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

export const Compare: React.FC = () => (
  <AbsoluteFill>
    {THEME_NAMES.map((name, i) => (
      <Sequence key={name} from={i * CUT_FRAMES} durationInFrames={CUT_FRAMES}>
        <Cut name={name} index={i} />
      </Sequence>
    ))}
    <Sequence from={CUT_FRAMES * THEME_NAMES.length} durationInFrames={GRID_FRAMES}>
      <Grid />
    </Sequence>
  </AbsoluteFill>
);
