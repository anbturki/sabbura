/** Step kinds added on top of the engine's STEP_KINDS. */
export const FX_STEP_KINDS = ["erase", "parallel"] as const;
export type FxStepKind = (typeof FX_STEP_KINDS)[number];
export const [ERASE, PARALLEL] = FX_STEP_KINDS;
