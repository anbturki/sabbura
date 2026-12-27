import type { CameraMode } from "./timeline";

/** One spoken phrase. `pauseAfter` is silence cut in after it so the pen can catch up (`sabbura voice`). */
export type NarrationPhrase = { text: string; camera?: CameraMode; pauseAfter?: number };

/** A text-to-speech voice for one video, in place of the one in the settings: export it from narration.ts as VOICE. `id`, `model` and `seed` are part of the cache key: changing one re-narrates (spends credits). */
export type VoiceSpec = {
  id: string;
  name: string;
  model: string;
  seed: number;
  /** Seconds of silence before the first word, while the title is written. */
  leadIn?: number;
};
