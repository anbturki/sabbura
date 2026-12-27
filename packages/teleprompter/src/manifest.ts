import { anchorRanges, findQuote, type CardNote, type WordRange } from "./notes";
import { INSERT, rangeOf, REPLACE, type CardSuggestion, type SuggestionKind } from "./suggestions";
import { cardWords, replaceWords, scriptDirection, TEXT_DIRECTIONS, type TextDirection } from "./text";

/**
 * A video's teleprompter.json: one card per sentence, each with every wording it has had. `text` is always the active
 * wording, so a reader of the file (or a script that cues on it) never needs to know about versions.
 */
export type CardVersion = { text: string; createdAt?: string };

export type ManifestCard = {
  scene: number;
  /** Replaces "Scene N" in the status line when the script numbers its own lines ("3.4"). */
  label?: string;
  text: string;
  versions: CardVersion[];
  /** Index into `versions` of the wording to read. */
  active: number;
  /** Comments on words of the card; they follow their words across versions. */
  notes: CardNote[];
  /** Changes proposed for the card, waiting to be accepted or rejected. */
  suggestions: CardSuggestion[];
  /** Set when the card was deleted but can still be restored; the card keeps its place, so card numbers never shift. */
  deletedAt?: string;
};

export const isLive = (card: ManifestCard) => card.deletedAt === undefined;
export const liveCards = (manifest: Manifest): ManifestCard[] => manifest.cards.filter(isLive);

export type Manifest = {
  slug: string;
  title: string;
  /** Step through each card one pause-marked phrase at a time. */
  phrases?: boolean;
  /** Capitalised words that are not stress marks (API, AI); derived from the cards when left out. */
  acronyms?: string[];
  /** Reading direction of every line; derived from all the cards when left out. */
  direction?: TextDirection;
  cards: ManifestCard[];
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";

const fail = (path: string, problem: string): never => {
  throw new Error(`teleprompter manifest: ${path} ${problem}`);
};

const versionOf = (raw: unknown, path: string): CardVersion => {
  if (!isRecord(raw) || !isString(raw.text)) return fail(path, "needs a text");
  return { text: raw.text, createdAt: isString(raw.createdAt) ? raw.createdAt : undefined };
};

const suggestionOf = (raw: unknown, path: string): CardSuggestion => {
  if (!isRecord(raw)) return fail(path, "is not an object");
  const kind = [REPLACE, INSERT].find((known) => known === raw.kind);
  if (!isString(raw.id) || !isString(raw.text) || kind === undefined) return fail(path, "needs id, kind and text");
  return {
    id: raw.id,
    kind,
    text: raw.text,
    quote: isString(raw.quote) ? raw.quote : undefined,
    from: integerOf(raw.from),
    to: integerOf(raw.to),
    reason: isString(raw.reason) ? raw.reason : undefined,
    createdAt: isString(raw.createdAt) ? raw.createdAt : undefined,
  };
};

const integerOf = (value: unknown): number | undefined => (typeof value === "number" && Number.isInteger(value) ? value : undefined);

const noteOf = (raw: unknown, path: string): CardNote => {
  if (!isRecord(raw)) return fail(path, "is not an object");
  const from = integerOf(raw.from);
  const to = integerOf(raw.to);
  if (!isString(raw.id) || !isString(raw.quote) || from === undefined || to === undefined) return fail(path, "needs id, quote, from and to");
  return { id: raw.id, from, to, quote: raw.quote, note: isString(raw.note) ? raw.note : undefined, createdAt: isString(raw.createdAt) ? raw.createdAt : undefined, resolvedAt: isString(raw.resolvedAt) ? raw.resolvedAt : undefined };
};

/** A card written by hand may have only `text`; it becomes its own first version. */
const cardOf = (raw: unknown, i: number): ManifestCard => {
  const path = `cards[${i}]`;
  if (!isRecord(raw)) return fail(path, "is not an object");
  const scene = typeof raw.scene === "number" ? raw.scene : 1;
  const label = isString(raw.label) ? raw.label : undefined;
  const versions = Array.isArray(raw.versions) ? raw.versions.map((v, j) => versionOf(v, `${path}.versions[${j}]`)) : [];
  if (versions.length === 0) {
    if (!isString(raw.text)) return fail(path, "needs a text or versions");
    versions.push({ text: raw.text });
  }
  const wanted = typeof raw.active === "number" ? raw.active : versions.length - 1;
  const active = Math.max(0, Math.min(versions.length - 1, Math.floor(wanted)));
  const notes = Array.isArray(raw.notes) ? raw.notes.map((n, j) => noteOf(n, `${path}.notes[${j}]`)) : [];
  const suggestions = Array.isArray(raw.suggestions) ? raw.suggestions.map((s, j) => suggestionOf(s, `${path}.suggestions[${j}]`)) : [];
  return { scene, label, text: versions[active]?.text ?? "", versions, active, notes, suggestions, deletedAt: isString(raw.deletedAt) ? raw.deletedAt : undefined };
};

export const parseManifest = (raw: unknown): Manifest => {
  if (!isRecord(raw)) return fail("root", "is not an object");
  if (!isString(raw.slug) || !isString(raw.title)) return fail("root", "needs slug and title");
  if (!Array.isArray(raw.cards)) return fail("cards", "is not a list");
  const acronyms = Array.isArray(raw.acronyms) ? raw.acronyms.filter(isString) : undefined;
  const direction = TEXT_DIRECTIONS.find((known) => known === raw.direction);
  return { slug: raw.slug, title: raw.title, phrases: raw.phrases === true, acronyms, direction, cards: raw.cards.map(cardOf) };
};

/** Every capitalised word in the cards, so a hand-written manifest has no CAPS-stress marks by accident (LLM, JSON). */
export const capsWords = (cards: ManifestCard[]): string[] => {
  const tokens = cards.flatMap((card) => card.text.split(/\s+/).map((word) => word.replace(/[^A-Za-z0-9]/g, "")));
  return [...new Set(tokens.filter((token) => token.length > 1 && token === token.toUpperCase() && /[A-Z]/.test(token)))];
};

export const acronymsOf = (manifest: Manifest): string[] => manifest.acronyms ?? capsWords(manifest.cards);

export const directionOf = (manifest: Manifest): TextDirection => manifest.direction ?? scriptDirection(manifest.cards.map((card) => card.text));

const withCard = (manifest: Manifest, index: number, change: (card: ManifestCard) => ManifestCard): Manifest => {
  const card = manifest.cards[index];
  if (!card) throw new Error(`no card ${index}`);
  return { ...manifest, cards: manifest.cards.map((c, i) => (i === index ? change(c) : c)) };
};

/** A new wording for a card, made active. The same wording as the active one changes nothing. */
export const addVersion = (manifest: Manifest, index: number, text: string, createdAt: string): Manifest =>
  withCard(manifest, index, (card) => {
    const wording = text.trim();
    if (wording.length === 0) throw new Error("a line cannot be empty");
    if (wording === card.text) return card;
    const versions = [...card.versions, { text: wording, createdAt }];
    return { ...card, versions, active: versions.length - 1, text: wording };
  });

export const setActiveVersion = (manifest: Manifest, index: number, version: number): Manifest =>
  withCard(manifest, index, (card) => {
    const chosen = card.versions[version];
    if (!chosen) throw new Error(`card ${index} has no version ${version}`);
    return { ...card, active: version, text: chosen.text };
  });

/** A new card after card `after` (at the end when left out), in the same scene as its neighbour. */
export const addCard = (manifest: Manifest, after: number | undefined, text: string, label?: string): Manifest => {
  const wording = text.trim();
  if (wording.length === 0) throw new Error("a line cannot be empty");
  const at = after === undefined ? manifest.cards.length : after + 1;
  if (!Number.isInteger(at) || at < 0 || at > manifest.cards.length) throw new Error(`no card ${after}`);
  const scene = manifest.cards[at - 1]?.scene ?? manifest.cards[at]?.scene ?? 1;
  const card: ManifestCard = { scene, label, text: wording, versions: [{ text: wording }], active: 0, notes: [], suggestions: [] };
  return { ...manifest, cards: [...manifest.cards.slice(0, at), card, ...manifest.cards.slice(at)] };
};

const keepsALiveCard = (manifest: Manifest, index: number) => manifest.cards.some((card, i) => i !== index && isLive(card));

/** Deletes a card for good, with its wordings and comments; a script keeps at least one live card. */
export const removeCard = (manifest: Manifest, index: number): Manifest => {
  if (!manifest.cards[index]) throw new Error(`no card ${index}`);
  if (!keepsALiveCard(manifest, index)) throw new Error("a script needs at least one card");
  return { ...manifest, cards: manifest.cards.filter((_, i) => i !== index) };
};

/** Hides a card from reading and exports without losing it; restoring brings it back in the same place. */
export const deleteCard = (manifest: Manifest, index: number, deletedAt: string): Manifest =>
  withCard(manifest, index, (card) => {
    if (!isLive(card)) return card;
    if (!keepsALiveCard(manifest, index)) throw new Error("a script needs at least one card");
    return { ...card, deletedAt };
  });

export const restoreCard = (manifest: Manifest, index: number): Manifest => withCard(manifest, index, (card) => ({ ...card, deletedAt: undefined }));

export type NewSuggestion = { kind: SuggestionKind; text: string; quote?: string; occurrence?: number; reason?: string };

/** Records a proposed change; the card's own wording is not touched. A quote must be in the line, and is stored with its position. */
export const addSuggestion = (manifest: Manifest, index: number, input: NewSuggestion, id: string, createdAt: string): Manifest =>
  withCard(manifest, index, (card) => {
    const text = input.text.trim();
    if (text.length === 0) throw new Error("a suggestion cannot be empty");
    const range = input.quote === undefined ? undefined : findQuote(card.text, input.quote, input.occurrence);
    if (input.quote !== undefined && !range) throw new Error(`"${input.quote}" is not in card ${index}`);
    const entry: CardSuggestion = {
      id,
      kind: input.kind,
      text,
      quote: range && cardWords(card.text).slice(range.from, range.to).join(" "),
      from: range?.from,
      to: range?.to,
      reason: input.reason?.trim() || undefined,
      createdAt,
    };
    return { ...card, suggestions: [...card.suggestions, entry] };
  });

const suggestionAt = (card: ManifestCard, id: string, index: number): CardSuggestion => {
  const found = card.suggestions.find((suggestion) => suggestion.id === id);
  if (!found) throw new Error(`card ${index} has no suggestion ${id}`);
  return found;
};

const withoutSuggestion = (manifest: Manifest, index: number, id: string): Manifest =>
  withCard(manifest, index, (card) => ({ ...card, suggestions: card.suggestions.filter((suggestion) => suggestion.id !== id) }));

/** Drops a suggestion, whether a person rejects it or the assistant withdraws it. */
export const rejectSuggestion = (manifest: Manifest, index: number, id: string): Manifest => {
  suggestionAt(cardAt(manifest, index), id, index);
  return withoutSuggestion(manifest, index, id);
};

const cardAt = (manifest: Manifest, index: number): ManifestCard => {
  const card = manifest.cards[index];
  if (!card) throw new Error(`no card ${index}`);
  return card;
};

/** Applies a suggestion (a new wording, or a new card after this one) and removes it; the earlier wording stays as a version. */
export const acceptSuggestion = (manifest: Manifest, index: number, id: string, now: string): Manifest => {
  const card = cardAt(manifest, index);
  const suggestion = suggestionAt(card, id, index);
  if (suggestion.kind === INSERT) return withoutSuggestion(addCard(manifest, index, suggestion.text), index, id);
  const range = rangeOf(suggestion);
  const target = range && anchorRanges(card.text, [range]).anchored[0]?.range;
  if (range && !target) throw new Error("the words this suggestion replaces are no longer in the line; reject it");
  const wording = target ? replaceWords(card.text, target.from, target.to, suggestion.text) : suggestion.text;
  return withoutSuggestion(addVersion(manifest, index, wording, now), index, id);
};

export type NewNote = WordRange & { note?: string };

const noteText = (text: string | undefined) => {
  const trimmed = text?.trim();
  return trimmed === "" ? undefined : trimmed;
};

/** A comment on a run of words; the words are read from the card, not trusted from the caller. */
export const addNote = (manifest: Manifest, index: number, input: NewNote, id: string, createdAt: string): Manifest =>
  withCard(manifest, index, (card) => {
    const words = cardWords(card.text);
    const { from, to } = input;
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to <= from || to > words.length) throw new Error(`words ${from}-${to} are not in the line`);
    const entry: CardNote = { id, from, to, quote: words.slice(from, to).join(" "), note: noteText(input.note), createdAt };
    return { ...card, notes: [...card.notes, entry] };
  });

const withNote = (manifest: Manifest, index: number, id: string, change: (notes: CardNote[], at: number) => CardNote[]): Manifest =>
  withCard(manifest, index, (card) => {
    const at = card.notes.findIndex((note) => note.id === id);
    if (at < 0) throw new Error(`card ${index} has no note ${id}`);
    return { ...card, notes: change(card.notes, at) };
  });

/** Empty text leaves the words highlighted with nothing written. */
export const updateNote = (manifest: Manifest, index: number, id: string, text: string): Manifest =>
  withNote(manifest, index, id, (notes, at) => notes.map((note, i) => (i === at ? { ...note, note: noteText(text) } : note)));

/** `resolvedAt` set marks the comment resolved; left out, it is open again. */
export const setNoteResolved = (manifest: Manifest, index: number, id: string, resolvedAt?: string): Manifest =>
  withNote(manifest, index, id, (notes, at) => notes.map((note, i) => (i === at ? { ...note, resolvedAt } : note)));

export const removeNote = (manifest: Manifest, index: number, id: string): Manifest => withNote(manifest, index, id, (notes, at) => notes.filter((_, i) => i !== at));

/** A card never edited or annotated stays plain `{ scene, label, text }`, so a hand-written manifest keeps reading as a script. */
const cardJson = ({ scene, label, text, versions, active, notes, suggestions, deletedAt }: ManifestCard) => {
  const edited = versions.length > 1;
  return { scene, label, text, active: edited ? active : undefined, versions: edited ? versions : undefined, notes: notes.length > 0 ? notes : undefined, suggestions: suggestions.length > 0 ? suggestions : undefined, deletedAt };
};

/** The file as written back: `text` first in every card, versions only where a line has been changed. */
export const serializeManifest = (manifest: Manifest): string =>
  `${JSON.stringify(
    {
      slug: manifest.slug,
      title: manifest.title,
      phrases: manifest.phrases,
      acronyms: manifest.acronyms,
      direction: manifest.direction,
      cards: manifest.cards.map(cardJson),
    },
    null,
    2,
  )}\n`;
