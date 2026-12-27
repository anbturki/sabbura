import { acceptSuggestion, addCard, addNote, addSuggestion, addVersion, deleteCard, isLive, rejectSuggestion, removeCard, removeNote, restoreCard, setActiveVersion, setNoteResolved, updateNote, type Manifest, type ManifestCard } from "./manifest";
import { anchorNotes, findQuote, isOpen, type CardNote } from "./notes";
import { INSERT, REPLACE, type CardSuggestion } from "./suggestions";
import { cardWords, phrases } from "./text";

/** The edits an agent can make in one call; each acts on a card by index or a comment by id. */
export const OP_KINDS = ["edit_line", "add_card", "delete_card", "restore_card", "purge_card", "use_version", "comment", "edit_comment", "resolve", "reopen", "delete_comment", "suggest", "suggest_card", "withdraw_suggestion", "accept_suggestion"] as const;
export const [EDIT_LINE, ADD_CARD, DELETE_CARD, RESTORE_CARD, PURGE_CARD, USE_VERSION, COMMENT, EDIT_COMMENT, RESOLVE, REOPEN, DELETE_COMMENT, SUGGEST, SUGGEST_CARD, WITHDRAW_SUGGESTION, ACCEPT_SUGGESTION] = OP_KINDS;

export type Op =
  | { op: typeof EDIT_LINE; card: number; text: string }
  | { op: typeof ADD_CARD; text: string; after?: number; label?: string }
  | { op: typeof DELETE_CARD | typeof RESTORE_CARD | typeof PURGE_CARD; card: number }
  | { op: typeof USE_VERSION; card: number; version: number }
  | { op: typeof COMMENT; card: number; text: string; quote?: string; occurrence?: number }
  | { op: typeof EDIT_COMMENT; id: string; text: string }
  | { op: typeof RESOLVE | typeof REOPEN | typeof DELETE_COMMENT | typeof WITHDRAW_SUGGESTION | typeof ACCEPT_SUGGESTION; id: string }
  | { op: typeof SUGGEST; card: number; text: string; quote?: string; occurrence?: number; reason?: string }
  | { op: typeof SUGGEST_CARD; card: number; text: string; reason?: string };

export const COMMENT_STATUSES = ["open", "resolved", "all"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];
export const [OPEN, RESOLVED] = COMMENT_STATUSES;

/** `line` shows each commented line once with its comments under it; `quote` is one short row per comment. */
export const COMMENT_CONTEXTS = ["line", "quote"] as const;
export type CommentContext = (typeof COMMENT_CONTEXTS)[number];
export const [LINE, QUOTE] = COMMENT_CONTEXTS;

export const DEFAULT_LIMIT = 25;
export const READ_LIMIT = 40;

export type CommentQuery = {
  status?: CommentStatus;
  card?: number;
  /** Case-insensitive text found in the comment, its quoted words, or its line. */
  query?: string;
  context?: CommentContext;
  limit?: number;
  offset?: number;
};

export type CommentHit = { script?: string; card: number; label: string; line: string; note: CardNote; detached: boolean };

const header = (card: ManifestCard, index: number) => `#${index} [${card.label ?? `scene ${card.scene}`}]`;

const openCount = (card: ManifestCard) => card.notes.filter(isOpen).length;

const statusMatches = (note: CardNote, status: CommentStatus) => status === "all" || (status === OPEN ? isOpen(note) : !isOpen(note));

const includes = (haystack: string | undefined, needle: string) => (haystack ?? "").toLowerCase().includes(needle);

/** Comments of live cards that match the query, in script order; nothing is cut here so callers can count and page. */
export const findComments = (manifest: Manifest, { status = OPEN, card, query }: CommentQuery = {}, script?: string): CommentHit[] => {
  const needle = query?.trim().toLowerCase();
  return manifest.cards.flatMap((entry, index) => {
    if (!isLive(entry) || (card !== undefined && index !== card)) return [];
    const { anchored, detached } = anchorNotes(entry.text, entry.notes);
    const rows = [...anchored.map(({ note }) => ({ note, detached: false })), ...detached.map((note) => ({ note, detached: true }))];
    return rows
      .filter(({ note }) => statusMatches(note, status))
      .filter(({ note }) => !needle || includes(note.note, needle) || includes(note.quote, needle) || includes(entry.text, needle))
      .map(({ note, detached: gone }) => ({ script, card: index, label: entry.label ?? `scene ${entry.scene}`, line: entry.text, note, detached: gone }));
  });
};

const noteTags = (hit: CommentHit, status: CommentStatus) => {
  const tags = [hit.detached ? "reworded" : "", status === "all" && !isOpen(hit.note) ? "resolved" : ""].filter(Boolean);
  return tags.length === 0 ? "" : ` [${tags.join(", ")}]`;
};

const noteBody = (hit: CommentHit, status: CommentStatus) => `${hit.note.id} "${hit.note.quote}"${noteTags(hit, status)}: ${hit.note.note ?? "(no text)"}`;

const where = (hit: CommentHit) => `${hit.script ? `${hit.script} ` : ""}#${hit.card} [${hit.label}]`;

const more = (shown: number, total: number, offset: number) => (offset + shown < total ? `\n+${total - offset - shown} more (offset ${offset + shown})` : "");

/** Matching comments as text. Paged by `limit` and `offset` so a big library never costs more than one page. */
export const commentsText = (hits: CommentHit[], { status = OPEN, context = LINE, limit = DEFAULT_LIMIT, offset = 0 }: CommentQuery = {}): string => {
  const page = hits.slice(offset, offset + limit);
  if (page.length === 0) return `no ${status === "all" ? "" : `${status} `}comments`;
  if (context === QUOTE) return page.map((hit) => `${where(hit)} ${noteBody(hit, status)}`).join("\n") + more(page.length, hits.length, offset);
  const lines = page.flatMap((hit, i) => {
    const previous = page[i - 1];
    const sameLine = previous && previous.script === hit.script && previous.card === hit.card;
    return sameLine ? [`  ${noteBody(hit, status)}`] : [`${where(hit)} ${hit.line}`, `  ${noteBody(hit, status)}`];
  });
  return lines.join("\n") + more(page.length, hits.length, offset);
};

/** Open comments of one script grouped under their line, so each line's text is sent once. */
export const listComments = (manifest: Manifest, query: CommentQuery = {}): string => commentsText(findComments(manifest, query), query);

export type ReadQuery = { from?: number; to?: number; query?: string; deleted?: boolean; suggestions?: boolean; limit?: number };

/** Lines as `#index [label] text`; only live cards unless `deleted` asks for the deleted ones. A text query or a range keeps it small. */
const suggestionLine = (suggestion: CardSuggestion) => {
  const target = suggestion.kind === INSERT ? "new card" : suggestion.quote === undefined ? "line" : `"${suggestion.quote}"`;
  return `  ${suggestion.id} ${target} -> ${suggestion.text}${suggestion.reason ? ` (${suggestion.reason})` : ""}`;
};

export const readCards = (manifest: Manifest, { from = 0, to = manifest.cards.length - 1, query, deleted = false, suggestions = false, limit = READ_LIMIT }: ReadQuery = {}): string => {
  const last = Math.min(to, manifest.cards.length - 1);
  const needle = query?.trim().toLowerCase();
  const matching = manifest.cards
    .map((card, index) => ({ card, index }))
    .filter(({ card, index }) => index >= from && index <= last && isLive(card) !== deleted && (!needle || includes(card.text, needle)) && (!suggestions || card.suggestions.length > 0));
  const page = matching.slice(0, limit);
  const rows = page.map(({ card, index }) => {
    const tags = [deleted ? "deleted" : "", card.versions.length > 1 ? `v${card.active + 1}/${card.versions.length}` : "", openCount(card) === 0 ? "" : `${openCount(card)} open`, card.suggestions.length === 0 ? "" : `${card.suggestions.length} suggested`].filter(Boolean);
    const line = `${header(card, index)} ${card.text}${tags.length === 0 ? "" : ` (${tags.join(", ")})`}`;
    return suggestions ? [line, ...card.suggestions.map(suggestionLine)].join("\n") : line;
  });
  const gone = manifest.cards.filter((card) => !isLive(card)).length;
  const summary = `${matching.length} of ${manifest.cards.length} cards${gone > 0 && !deleted ? `, ${gone} deleted` : ""}`;
  const rest = matching.length > page.length ? [`+${matching.length - page.length} more: narrow with from/to or query`] : [];
  return [summary, ...rows, ...rest].join("\n");
};

/** A card (or one of its phrases) with its open comments, for pasting to an agent that can then act on it by script, card and comment id. */
export const cardReference = (manifest: Manifest, script: string, index: number, phrase?: number): string => {
  const card = manifest.cards[index];
  if (!card) throw new Error(`no card ${index}`);
  const spoken = phrase === undefined ? undefined : phrases(card.text)[phrase];
  const comments = findComments(manifest, { card: index }, undefined).map((hit) => `  ${noteBody(hit, OPEN)}`);
  return [
    `script: ${script}`,
    `card: ${header(card, index)}`,
    ...(spoken === undefined ? [] : [`phrase ${phrase === undefined ? "" : phrase + 1}/${phrases(card.text).length}: ${spoken}`]),
    `text: ${card.text}`,
    ...(comments.length === 0 ? [] : ["comments:", ...comments]),
  ].join("\n");
};

const cardAt = (manifest: Manifest, index: number): ManifestCard => {
  const card = manifest.cards[index];
  if (!card) throw new Error(`no card ${index}`);
  return card;
};

const cardWithNote = (manifest: Manifest, id: string): number => {
  const index = manifest.cards.findIndex((card) => card.notes.some((note) => note.id === id));
  if (index < 0) throw new Error(`no comment ${id}`);
  return index;
};

const cardWithSuggestion = (manifest: Manifest, id: string): number => {
  const index = manifest.cards.findIndex((card) => card.suggestions.some((suggestion) => suggestion.id === id));
  if (index < 0) throw new Error(`no suggestion ${id}`);
  return index;
};

const applyOp = (manifest: Manifest, op: Op, newId: () => string, now: string): { manifest: Manifest; report: string } => {
  switch (op.op) {
    case EDIT_LINE: {
      const updated = addVersion(manifest, op.card, op.text, now);
      const versions = cardAt(updated, op.card).versions.length;
      return { manifest: updated, report: versions === cardAt(manifest, op.card).versions.length ? `#${op.card} unchanged` : `#${op.card} now v${versions}` };
    }
    case ADD_CARD: {
      const updated = addCard(manifest, op.after, op.text, op.label);
      const at = op.after === undefined ? manifest.cards.length : op.after + 1;
      return { manifest: updated, report: `added #${at}` };
    }
    case DELETE_CARD:
      return { manifest: deleteCard(manifest, op.card, now), report: `deleted #${op.card}` };
    case RESTORE_CARD:
      return { manifest: restoreCard(manifest, op.card), report: `restored #${op.card}` };
    case PURGE_CARD:
      return { manifest: removeCard(manifest, op.card), report: `purged #${op.card}` };
    case USE_VERSION:
      return { manifest: setActiveVersion(manifest, op.card, op.version - 1), report: `#${op.card} reading v${op.version}` };
    case COMMENT: {
      const card = cardAt(manifest, op.card);
      const range = op.quote === undefined ? { from: 0, to: cardWords(card.text).length } : findQuote(card.text, op.quote, op.occurrence);
      if (!range) throw new Error(`"${op.quote}" is not in card ${op.card}`);
      const id = newId();
      return { manifest: addNote(manifest, op.card, { ...range, note: op.text }, id, now), report: `#${op.card} comment ${id}` };
    }
    case EDIT_COMMENT:
      return { manifest: updateNote(manifest, cardWithNote(manifest, op.id), op.id, op.text), report: `${op.id} edited` };
    case RESOLVE:
      return { manifest: setNoteResolved(manifest, cardWithNote(manifest, op.id), op.id, now), report: `${op.id} resolved` };
    case REOPEN:
      return { manifest: setNoteResolved(manifest, cardWithNote(manifest, op.id), op.id), report: `${op.id} reopened` };
    case DELETE_COMMENT:
      return { manifest: removeNote(manifest, cardWithNote(manifest, op.id), op.id), report: `${op.id} deleted` };
    case SUGGEST: {
      const id = newId();
      const input = { kind: REPLACE, text: op.text, quote: op.quote, occurrence: op.occurrence, reason: op.reason };
      return { manifest: addSuggestion(manifest, op.card, input, id, now), report: `#${op.card} suggestion ${id}` };
    }
    case SUGGEST_CARD: {
      const id = newId();
      return { manifest: addSuggestion(manifest, op.card, { kind: INSERT, text: op.text, reason: op.reason }, id, now), report: `#${op.card} suggested card ${id}` };
    }
    case ACCEPT_SUGGESTION: {
      const card = cardWithSuggestion(manifest, op.id);
      return { manifest: acceptSuggestion(manifest, card, op.id, now), report: `${op.id} accepted` };
    }
    case WITHDRAW_SUGGESTION:
      return { manifest: rejectSuggestion(manifest, cardWithSuggestion(manifest, op.id), op.id), report: `${op.id} withdrawn` };
  }
};

/** Runs the edits in order; one failing edit rejects the whole call and nothing is saved, so a retry never half-repeats. */
export const applyOps = (manifest: Manifest, ops: Op[], newId: () => string, now: string): { manifest: Manifest; report: string[] } => {
  const report: string[] = [];
  let current = manifest;
  ops.forEach((op, i) => {
    try {
      const done = applyOp(current, op, newId, now);
      current = done.manifest;
      report.push(done.report);
    } catch (cause) {
      throw new Error(`edit ${i + 1} (${op.op}): ${cause instanceof Error ? cause.message : String(cause)}`);
    }
  });
  return { manifest: current, report };
};
