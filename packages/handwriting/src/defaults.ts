/** Pixels per second the pen moves while touching the board. */
export const PEN_SPEED = { write: 800, sketch: 1600 } as const;

/** How the drawing hand wobbles: another `seed` draws the same shapes differently, `wobble` 0 is ruler-straight. */
export type Hand = { seed: number; wobble: number };
export const DEFAULT_HAND: Hand = { seed: 7, wobble: 1 };

/** The camera circle. */
export type PresenterCircle = { diameter: number; margin: number };
export const PRESENTER_CIRCLE: PresenterCircle = { diameter: 220, margin: 40 };

export const PEN_VOLUME = 0.2;
export const PEN_SFX = "pen-scratch";
export const soundFile = (name: string) => `sfx/${name}.wav`;
