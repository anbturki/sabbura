import { isOpen } from "./notes";
import { liveCards, type Manifest } from "./manifest";

/** One script in a library: a folder named by its slug holding a teleprompter.json. */
export type ScriptInfo = { slug: string; title: string; cards: number; open: number; suggested: number; updatedAt: string };

const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
export const isSlug = (value: string) => SLUG_RE.test(value);

export const scriptInfo = (manifest: Manifest, slug: string, updatedAt: Date): ScriptInfo => ({
  slug,
  title: manifest.title,
  cards: liveCards(manifest).length,
  open: liveCards(manifest).reduce((count, card) => count + card.notes.filter(isOpen).length, 0),
  suggested: liveCards(manifest).reduce((count, card) => count + card.suggestions.length, 0),
  updatedAt: updatedAt.toISOString(),
});

/** One row per script, newest edit first: `slug | title | n cards | n open | date`. */
export const scriptsText = (scripts: ScriptInfo[]): string =>
  scripts.length === 0 ? "no scripts" : scripts.map((s) => `${s.slug} | ${s.title} | ${s.cards} cards | ${s.open} open | ${s.suggested} suggested | ${s.updatedAt.slice(0, 10)}`).join("\n");
