import { useId, type CSSProperties } from "react";
import type { BoardStroke, PenColor } from "@/lib/strokes";
import styles from "./strokes.module.css";

type Props = {
  strokes: BoardStroke[];
  width: number;
  height: number;
  label: string;
  pen?: PenColor;
  /** 2 writes twice as fast as the video. */
  speed?: number;
};

/** The masks reach past the board, as ink near its edge does. */
const MASK = { x: -100, y: -100 };

/** Draws the engine's strokes as it does: each path at its own time, and filled letters uncovered by a brush. */
export function Strokes({ strokes, width, height, label, pen, speed = 1 }: Props) {
  const id = useId();
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={styles.drawing} role="img" aria-label={label}>
      {strokes.map((stroke, i) => {
        const color = pen ?? stroke.color;
        const timing = {
          "--length": stroke.length,
          "--at": `${stroke.start / speed}s`,
          "--for": `${Math.max(0.02, stroke.seconds / speed)}s`,
        } as CSSProperties;
        const line = (paint: string) => (
          <path key={i} d={stroke.d} className={styles.stroke} style={timing} stroke={paint} strokeWidth={stroke.width} />
        );
        if (stroke.fill === undefined) return line(color);
        const mask = `${id}-${i}`;
        return (
          <g key={i}>
            <mask id={mask} maskUnits="userSpaceOnUse" x={MASK.x} y={MASK.y} width={width - 2 * MASK.x} height={height - 2 * MASK.y}>
              {line("#FFFFFF")}
            </mask>
            <path d={stroke.fill} fill={color} mask={`url(#${mask})`} />
          </g>
        );
      })}
    </svg>
  );
}
