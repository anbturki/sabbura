"use client";
import { useState } from "react";
import english from "@/data/board-en.json";
import { BOARD_LANGUAGES, PENS, type BoardLanguage, type BoardStroke, type PenColor } from "@/lib/strokes";
import styles from "./live-board.module.css";
import { Strokes } from "./strokes";

const SPEED = 2;
const SIZE = { width: 1920, height: 1080 };
const LABELS: Record<BoardLanguage, { name: string; alt: string }> = {
  en: { name: "English", alt: "A blackboard drawing of the water cycle: the sun heats the sea, water rises, cools into clouds, rains, and runs back to the sea." },
  ar: { name: "العربية", alt: "The same water cycle drawing written in Arabic, laid out from right to left." },
};

export function LiveBoard() {
  const [boards, setBoards] = useState<Record<BoardLanguage, BoardStroke[] | undefined>>({ en: english, ar: undefined });
  const [language, setLanguage] = useState<BoardLanguage>("en");
  const [pen, setPen] = useState<PenColor>();
  const [run, setRun] = useState(0);

  const writeIn = async (next: BoardLanguage) => {
    if (!boards[next]) {
      const { default: strokes } = await import("@/data/board-ar.json");
      setBoards((known) => ({ ...known, [next]: strokes }));
    }
    setLanguage(next);
  };

  return (
    <div>
      <div className={styles.canvas}>
        <Strokes key={`${language}-${pen}-${run}`} strokes={boards[language] ?? []} {...SIZE} label={LABELS[language].alt} pen={pen} speed={SPEED} />
      </div>
      <div className={styles.ledge}>
        <fieldset className={styles.pens}>
          <legend className="sr-only">Write the board with</legend>
          <label className={styles.pen}>
            <input type="radio" name="pen" checked={pen === undefined} onChange={() => setPen(undefined)} />
            <span className={styles.allPens} />
            <span className="sr-only">Every pen</span>
          </label>
          {PENS.map(({ name, color }) => (
            <label key={name} className={styles.pen}>
              <input type="radio" name="pen" checked={pen === color} onChange={() => setPen(color)} />
              <span className={styles.body} style={{ backgroundColor: color }} />
              <span className="sr-only">{name} pen</span>
            </label>
          ))}
        </fieldset>
        <div className={styles.controls}>
          {BOARD_LANGUAGES.map((code) => (
            <button key={code} type="button" lang={code} aria-pressed={language === code} className={styles.button} onClick={() => writeIn(code)}>
              {LABELS[code].name}
            </button>
          ))}
          <button type="button" className={styles.button} onClick={() => setRun(run + 1)}>
            Write it again
          </button>
        </div>
      </div>
    </div>
  );
}
