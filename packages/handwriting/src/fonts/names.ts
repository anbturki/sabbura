export const FONT_NAMES = ["shadows-into-light", "aref-ruqaa", "marhey"] as const;
export type FontName = (typeof FONT_NAMES)[number];
export const [SHADOWS_INTO_LIGHT, AREF_RUQAA, MARHEY] = FONT_NAMES;
