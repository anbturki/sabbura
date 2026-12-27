/** Pause marks in VO text: `/` short, `//` long. */
export const PAUSE_RE = /(\/\/|\/)/;
const LONG_PAUSE = "//";

export const SEGMENT_KINDS = ["words", "pause"] as const;
export type Segment =
  | { kind: (typeof SEGMENT_KINDS)[0]; words: { text: string; stress: boolean }[] }
  | { kind: (typeof SEGMENT_KINDS)[1]; long: boolean };

/** A CAPS word marks stress in the brief (`INVENTORY`) unless it is an acronym the script itself writes in capitals. */
const isStress = (word: string, acronyms: readonly string[]) => {
  const bare = word.replace(/[^A-Za-z0-9]/g, "");
  const caps = bare.replace(/[0-9]/g, "").length > 1 && bare === bare.toUpperCase();
  return caps && !acronyms.includes(bare);
};

const RTL_LETTERS_RE = /[\u0590-\u08FF]/g;
const LTR_LETTERS_RE = /[A-Za-z]/g;

export const TEXT_DIRECTIONS = ["rtl", "ltr"] as const;
export type TextDirection = (typeof TEXT_DIRECTIONS)[number];
export const [RTL, LTR] = TEXT_DIRECTIONS;

/** Direction from the script most of the letters are in, so an Arabic line opening with "TypeSafe" still reads right to left. */
export const textDirection = (text: string): TextDirection => {
  const rtl = text.match(RTL_LETTERS_RE)?.length ?? 0;
  const ltr = text.match(LTR_LETTERS_RE)?.length ?? 0;
  return rtl > ltr ? RTL : LTR;
};

/**
 * One direction for a whole script, from all of its text together. Judged line by line, an Arabic phrase heavy with
 * English terms ("reasoning models زي o1 من OpenAI أو DeepSeek R1") counts as English and its words come out reversed.
 */
export const scriptDirection = (texts: string[]): TextDirection => textDirection(texts.join(" "));

/** Card text split at its pause marks into the phrases read one at a time in phrase mode. */
export const phrases = (text: string): string[] =>
  text
    .split(PAUSE_RE)
    .filter((part) => !PAUSE_RE.test(part))
    .map((part) => part.trim())
    .filter(Boolean);

/** Card text split into word runs and pause marks for rendering. */
export const segments = (text: string, acronyms: readonly string[] = []): Segment[] =>
  text.split(PAUSE_RE).flatMap((part): Segment[] => {
    if (PAUSE_RE.test(part)) return [{ kind: "pause", long: part === LONG_PAUSE }];
    const words = part.split(/\s+/).filter(Boolean);
    return words.length ? [{ kind: "words", words: words.map((w) => ({ text: w, stress: isStress(w, acronyms) })) }] : [];
  });

/** The text without its nth phrase (0-based, as `phrases` counts) and one pause mark beside it. */
export const withoutPhrase = (text: string, phrase: number): string => {
  const parts = text.split(PAUSE_RE);
  const spoken = parts.map((_, i) => i).filter((i) => i % 2 === 0 && (parts[i] ?? "").trim() !== "");
  const target = spoken[phrase];
  if (target === undefined) throw new Error(`no phrase ${phrase}`);
  if (spoken.length === 1) throw new Error("a card needs at least one phrase; delete the card instead");
  const dropped = new Set([target, target + 1 < parts.length ? target + 1 : target - 1]);
  return parts
    .filter((_, i) => !dropped.has(i))
    .join("")
    .replace(/^[\s/]+|[\s/]+$/g, "");
};

/** `text` with words `from` up to `to` (as `cardWords` counts) swapped for `replacement`; pause marks and the rest are kept. */
export const replaceWords = (text: string, from: number, to: number, replacement: string): string => {
  let index = 0;
  const swapped = text
    .split(PAUSE_RE)
    .map((part) =>
      PAUSE_RE.test(part)
        ? part
        : part.replace(/\S+/g, (word) => {
            const at = index++;
            if (at === from) return replacement;
            return at > from && at < to ? "" : word;
          }),
    )
    .join("");
  return swapped.replace(/[ \t]{2,}/g, " ").trim();
};

/** The words of a card in reading order, pause marks left out: the unit a highlight or comment is anchored to. */
export const cardWords = (text: string): string[] => segments(text).flatMap((segment) => ("words" in segment ? segment.words.map((word) => word.text) : []));
