import { useEffect } from "react";

const NEXT_KEYS = ["ArrowDown", " ", "PageDown", "Enter"] as const;
const BACK_KEYS = ["ArrowUp", "PageUp", "Backspace"] as const;
const NEXT_CARD_KEYS = ["ArrowRight"] as const;
const BACK_CARD_KEYS = ["ArrowLeft"] as const;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export type TeleprompterMoves = { next: () => void; back: () => void; nextCard: () => void; backCard: () => void };

/**
 * Space/Down/PageDown/Enter next, Up/PageUp/Backspace back; pedals and clickers send the same keys.
 * Right/Left move a whole card even when `next`/`back` step one phrase.
 */
export const useTeleprompterKeys = (enabled: boolean, moves: TeleprompterMoves) => {
  useEffect(() => {
    if (!enabled) return;
    const bindings: [readonly string[], () => void][] = [
      [NEXT_KEYS, moves.next],
      [BACK_KEYS, moves.back],
      [NEXT_CARD_KEYS, moves.nextCard],
      [BACK_CARD_KEYS, moves.backCard],
    ];
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
      const move = bindings.find(([keys]) => keys.includes(event.key))?.[1];
      if (!move) return;
      event.preventDefault();
      move();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled, moves]);
};

/** Keeps the screen awake while mounted; the browser drops the lock when the tab is hidden, so it is taken again on return. */
export const useWakeLock = () => {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    const acquire = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then(
        (sentinel) => {
          lock = sentinel;
        },
        () => undefined,
      );
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, []);
};
