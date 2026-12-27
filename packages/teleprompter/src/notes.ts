import { cardWords } from "./text";

/** Word positions in a card, `to` exclusive; pause marks are not words. */
export type WordRange = { from: number; to: number };

/**
 * A comment: the highlighted words and what to remember about them. `quote` is what was selected, so the comment finds
 * its words again when the card is reworded. `resolvedAt` is set once it is dealt with.
 */
export type CardNote = WordRange & { id: string; quote: string; note?: string; createdAt?: string; resolvedAt?: string };

export const isOpen = (note: CardNote) => note.resolvedAt === undefined;

export type AnchoredNote = { note: CardNote; range: WordRange };
export type AnchoredNotes = { anchored: AnchoredNote[]; detached: CardNote[] };
export type WordMark = { noteId: string };

const sameWords = (words: string[], at: number, quote: string[]) => quote.every((word, i) => words[at + i] === word);

/** The start of the quote nearest to where it used to be, or undefined when the wording no longer has it. */
const relocate = (words: string[], quote: string[], near: number): number | undefined => {
  const starts = words.map((_, i) => i).filter((i) => sameWords(words, i, quote));
  return starts.sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
};

type Anchorable = WordRange & { quote: string };

/** Puts each item on the words it quotes in the current wording; one whose words are gone is detached, not lost. */
export const anchorRanges = <T extends Anchorable>(text: string, items: T[]): { anchored: { item: T; range: WordRange }[]; detached: T[] } => {
  const words = cardWords(text);
  const result: { anchored: { item: T; range: WordRange }[]; detached: T[] } = { anchored: [], detached: [] };
  for (const item of items) {
    const quote = item.quote.split(" ");
    const start = sameWords(words, item.from, quote) ? item.from : relocate(words, quote, item.from);
    if (start === undefined) result.detached.push(item);
    else result.anchored.push({ item, range: { from: start, to: start + quote.length } });
  }
  return result;
};

/** The same for comments. */
export const anchorNotes = (text: string, notes: CardNote[]): AnchoredNotes => {
  const { anchored, detached } = anchorRanges(text, notes);
  return { anchored: anchored.map(({ item, range }) => ({ note: item, range })), detached };
};

/** Per word of an open comment: the comment to open on click. A resolved comment leaves its words unmarked. */
export const wordMarks = (anchored: AnchoredNote[]): Map<number, WordMark> => {
  const marks = new Map<number, WordMark>();
  for (const { note, range } of anchored.filter((entry) => isOpen(entry.note))) {
    for (let i = range.from; i < range.to; i++) marks.set(i, marks.get(i) ?? { noteId: note.id });
  }
  return marks;
};

/** The words of `quote` as the nth time (1-based) they appear in the card text; pause marks in either are ignored. */
export const findQuote = (text: string, quote: string, occurrence = 1): WordRange | undefined => {
  const words = cardWords(text);
  const wanted = cardWords(quote);
  if (wanted.length === 0) return undefined;
  const starts = words.map((_, i) => i).filter((i) => sameWords(words, i, wanted));
  const start = starts[occurrence - 1];
  return start === undefined ? undefined : { from: start, to: start + wanted.length };
};
