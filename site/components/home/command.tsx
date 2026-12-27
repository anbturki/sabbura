"use client";
import { useState } from "react";
import styles from "./command.module.css";

const COPY_STATES = { idle: "Copy", copied: "Copied", failed: "Press Ctrl+C" } as const;
type CopyState = keyof typeof COPY_STATES;
const SHOWN_MS = 2000;

export function Command({ children }: { children: string }) {
  const [state, setState] = useState<CopyState>("idle");
  const copy = async () => {
    const copied = await navigator.clipboard.writeText(children).then(
      () => true,
      () => false,
    );
    setState(copied ? "copied" : "failed");
    setTimeout(() => setState("idle"), SHOWN_MS);
  };
  return (
    <div className={styles.command}>
      <code className={styles.text}>{children}</code>
      <button type="button" className={styles.copy} onClick={copy} aria-label="Copy the install command">
        <span aria-live="polite">{COPY_STATES[state]}</span>
      </button>
    </div>
  );
}
