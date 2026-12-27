import type { WordRange } from "./notes";

/** `replace` swaps the quoted words (or the whole line when no words are quoted) for `text`; `insert` proposes a new card after this one. */
export const SUGGESTION_KINDS = ["replace", "insert"] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];
export const [REPLACE, INSERT] = SUGGESTION_KINDS;

/**
 * A change proposed for a card and waiting for a person to accept or reject it; nothing in the script changes until then.
 * `from` / `to` / `quote` are set when only some words are to be replaced, and anchor like a comment's words.
 */
export type CardSuggestion = {
  id: string;
  kind: SuggestionKind;
  text: string;
  quote?: string;
  from?: number;
  to?: number;
  reason?: string;
  createdAt?: string;
};

export type SuggestionRange = WordRange & { quote: string };

/** The anchored words of a replace suggestion for some words, or undefined for a whole-line or insert suggestion. */
export const rangeOf = (suggestion: CardSuggestion): (SuggestionRange & CardSuggestion) | undefined =>
  suggestion.quote !== undefined && suggestion.from !== undefined && suggestion.to !== undefined
    ? { ...suggestion, quote: suggestion.quote, from: suggestion.from, to: suggestion.to }
    : undefined;
