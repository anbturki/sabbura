import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { useTeleprompterKeys, useWakeLock } from "./hooks";
import { ContextMenu, type MenuItem } from "./ContextMenu";
import { anchorNotes, anchorRanges, isOpen, wordMarks, type AnchoredNote, type CardNote, type WordMark, type WordRange } from "./notes";
import { INSERT, rangeOf, type CardSuggestion } from "./suggestions";
import { cardWords, phrases as cardPhrases, scriptDirection, segments, type TextDirection } from "./text";

/** `label` replaces "Scene N" in the status line when the script numbers its own lines (e.g. "3.4"). */
export type TeleprompterCard = { scene: number; text: string; label?: string; notes?: CardNote[]; suggestions?: CardSuggestion[] };
/** `phrases`: step through each card one pause-marked phrase at a time (glance, then say it to the lens). `notes`: show comments. */
export type TeleprompterSettings = { size: number; mirror: boolean; phrases: boolean; notes: boolean };

export const TEXT_SIZE = { min: 24, max: 120, step: 6, initial: 56 } as const;
export const DEFAULT_SETTINGS: TeleprompterSettings = { size: TEXT_SIZE.initial, mirror: false, phrases: false, notes: true };

/** -1 is the instructions screen, `cards.length` the end screen. */
export const clampIndex = (index: number, count: number) => Math.max(-1, Math.min(index, count));

/** Where a run of text sits in its card (`offset` words in) and which of its words carry notes. */
type Marking = { offset: number; marks: ReadonlyMap<number, WordMark>; suggested: ReadonlySet<number>; onOpen?: (noteId: string) => void };

const wordClass = (stress: boolean, mark: WordMark | undefined, suggested: boolean) => {
  const classes = [stress ? "tp-stress" : "", mark ? "tp-hl" : "", suggested ? "tp-sug" : ""].filter(Boolean);
  return classes.length === 0 ? undefined : classes.join(" ");
};

const hasTextSelected = () => window.getSelection()?.isCollapsed === false;

const CardText = ({ text, acronyms, marking }: { text: string; acronyms: readonly string[]; marking?: Marking }) => {
  let next = marking?.offset ?? 0;
  const open = (event: MouseEvent, noteId: string) => {
    event.stopPropagation();
    if (!hasTextSelected()) marking?.onOpen?.(noteId);
  };
  return (
    <>
      {segments(text, acronyms).map((segment, i) => {
        if (segment.kind === "pause") return <span key={i} className={segment.long ? "tp-pause tp-pause-long" : "tp-pause"} aria-label="pause" />;
        return (
          <span key={i}>
            {segment.words.map((word, j) => {
              const index = next++;
              const mark = marking?.marks.get(index);
              const opens = mark !== undefined && marking?.onOpen !== undefined;
              return (
                <Fragment key={j}>
                  {j > 0 ? " " : ""}
                  <span data-word={marking ? index : undefined} className={wordClass(word.stress, mark, marking?.suggested.has(index) ?? false)} onClick={opens ? (event) => open(event, mark.noteId) : undefined}>
                    {word.text}
                  </span>
                </Fragment>
              );
            })}
          </span>
        );
      })}
    </>
  );
};

const phraseCount = (card: TeleprompterCard | undefined, on: boolean) => (on && card ? cardPhrases(card.text).length : 1);

/** The colour bar beside a card or phrase that has comments (amber), suggestions (teal) or both. */
const flagClass = (hasComments: boolean, hasSuggestions: boolean): string | undefined => {
  if (hasComments && hasSuggestions) return "tp-flag tp-flag-both";
  if (hasComments) return "tp-flag tp-flag-note";
  if (hasSuggestions) return "tp-flag tp-flag-sug";
  return undefined;
};

const touches = (words: ReadonlySet<number> | ReadonlyMap<number, unknown>, from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i).some((i) => words.has(i));

const phraseClass = (i: number, current: number) => {
  if (i < current) return "tp-phrase tp-phrase-done";
  if (i === current) return "tp-phrase tp-phrase-now";
  return "tp-phrase";
};

type LineHandlers = { onSelect: (phrase: number) => void; onEdit?: () => void; dir: TextDirection; marking: Omit<Marking, "offset"> };

/** Every phrase of the card on its own line, the one to say now lit and kept in view. A click makes a line the one to say. */
const PhraseList = ({ text, acronyms, current, onSelect, onEdit, dir, marking }: { text: string; acronyms: readonly string[]; current: number } & LineHandlers) => {
  const now = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    now.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [current]);
  const list = cardPhrases(text);
  const offsets = list.reduce<number[]>((starts, phrase, i) => [...starts, (starts[i] ?? 0) + cardWords(phrase).length], [0]);
  return (
    <div className="tp-phrases">
      <small className="tp-phrase-count">
        {current + 1} / {list.length}
      </small>
      {list.map((phrase, i) => (
        <p key={i} ref={i === current ? now : undefined} className={[phraseClass(i, current), flagClass(touches(marking.marks, offsets[i] ?? 0, offsets[i + 1] ?? 0), touches(marking.suggested, offsets[i] ?? 0, offsets[i + 1] ?? 0))].filter(Boolean).join(" ")} dir={dir} data-from={offsets[i]} data-to={offsets[i + 1]} data-phrase={i} onClick={() => (hasTextSelected() ? undefined : onSelect(i))} onDoubleClick={onEdit}>
          <CardText text={phrase} acronyms={acronyms} marking={{ ...marking, offset: offsets[i] ?? 0 }} />
        </p>
      ))}
    </div>
  );
};

const Intro = ({ count, phrases, annotate, onStart }: { count: number; phrases: boolean; annotate: boolean; onStart: () => void }) => (
  <section className="tp-intro">
    <h1>Record every card in one take, with silence between them.</h1>
    <ol>
      <li>
        <strong>Landscape, 30 fps, camera at eye level.</strong> Look into the lens.
      </li>
      <li>
        <strong>Head and shoulders, centred,</strong> a little space above your head: the same shot is shown full screen and cropped into a circle.
      </li>
      <li>
        <strong>Quiet room, light on your face,</strong> microphone close, plain background.
      </li>
      <li>
        <strong>Start recording, wait 2 seconds,</strong> read the card, stay silent about 2 seconds, then go to the next card.
      </li>
      <li>
        <strong>Flubbed a line?</strong> Stay silent 2 seconds and read the whole card again. The last complete take is used.
      </li>
      {phrases ? (
        <li>
          <strong>Space or Down shows the next part;</strong> glance, then say it to the lens. Up goes back one part. Right jumps to the next card, Left to the previous one. Click a line to make it the current one.
        </li>
      ) : (
        <li>
          Pause briefly at each <span className="tp-pause" /> mark, longer at <span className="tp-pause tp-pause-long" />.
        </li>
      )}
    </ol>
    <p className="tp-meta">
      {count} cards. Press Space or{" "}
      <button type="button" className="tp-start" onClick={onStart}>
        start with card 1
      </button>
      . Double-click a line to change its wording.{annotate ? " Select words to comment on them." : ""}
    </p>
  </section>
);

const End = () => (
  <section className="tp-end">
    <h2>That was the last card.</h2>
    <p>Stay silent for 2 seconds, then stop recording.</p>
  </section>
);

type SelectionTarget = { range: WordRange; x: number; y: number };

/** The words of the current card the reader has selected, and where to show the bar for them. */
const readSelection = (root: HTMLElement | null): SelectionTarget | undefined => {
  const selection = window.getSelection();
  if (!root || !selection || selection.rangeCount === 0 || selection.isCollapsed) return undefined;
  const range = selection.getRangeAt(0);
  const hit = [...root.querySelectorAll<HTMLElement>("[data-word]")].filter((word) => range.intersectsNode(word)).map((word) => Number(word.dataset.word));
  if (hit.length === 0) return undefined;
  const box = range.getBoundingClientRect();
  return { range: { from: Math.min(...hit), to: Math.max(...hit) + 1 }, x: box.left + box.width / 2, y: box.bottom };
};

const SelectionBar = ({ target, onPick }: { target: SelectionTarget; onPick: () => void }) => (
  <div className="tp-select-bar" style={{ left: Math.max(100, Math.min(target.x, window.innerWidth - 100)), top: target.y + 8 }} onMouseDown={(event) => event.preventDefault()}>
    <button type="button" onClick={onPick}>
      Comment
    </button>
  </div>
);

type NoteRow = { note: CardNote; detached: boolean };

const NoteItem = ({ row, onOpen, onResolve }: { row: NoteRow; onOpen?: (noteId: string) => void; onResolve?: (noteId: string, resolved: boolean) => void }) => {
  const { note, detached } = row;
  const done = !isOpen(note);
  return (
    <li className={done ? "tp-note tp-note-done" : "tp-note"}>
      <button type="button" className="tp-note-text" disabled={!onOpen} onClick={() => onOpen?.(note.id)}>
        <q>{note.quote}</q>
        <span dir="auto">{note.note}</span>
        {detached && <em>line reworded</em>}
      </button>
      {onResolve && (
        <button type="button" className="tp-note-action" onClick={() => onResolve(note.id, !done)}>
          {done ? "Reopen" : "Resolve"}
        </button>
      )}
    </li>
  );
};

/** The comments on the current card, open ones first, resolved ones behind a toggle; includes comments whose words the current wording no longer has. */
const NoteList = ({ anchored, detached, onOpen, onResolve }: { anchored: AnchoredNote[]; detached: CardNote[]; onOpen?: (noteId: string) => void; onResolve?: (noteId: string, resolved: boolean) => void }) => {
  const [showResolved, setShowResolved] = useState(false);
  const rows = [...anchored.map(({ note }) => ({ note, detached: false })), ...detached.map((note) => ({ note, detached: true }))];
  const open = rows.filter((row) => isOpen(row.note));
  const resolved = rows.filter((row) => !isOpen(row.note));
  if (rows.length === 0) return null;
  return (
    <ul className="tp-notes">
      {open.map((row) => (
        <NoteItem key={row.note.id} row={row} onOpen={onOpen} onResolve={onResolve} />
      ))}
      {resolved.length > 0 && (
        <li>
          <button type="button" className="tp-note-toggle" onClick={() => setShowResolved(!showResolved)}>
            {showResolved ? "Hide" : "Show"} resolved ({resolved.length})
          </button>
        </li>
      )}
      {showResolved && resolved.map((row) => <NoteItem key={row.note.id} row={row} onOpen={onOpen} onResolve={onResolve} />)}
    </ul>
  );
};

type MenuTarget = { x: number; y: number; range?: WordRange; commentLabel: string; phrase?: number; noteId?: string; copy?: string };

const NO_MARKS: ReadonlyMap<number, WordMark> = new Map();
const NO_WORDS: ReadonlySet<number> = new Set();

const SuggestionItem = ({ suggestion, detached, onAccept, onReject }: { suggestion: CardSuggestion; detached: boolean; onAccept?: (id: string) => void; onReject?: (id: string) => void }) => {
  const what = suggestion.kind === INSERT ? "New card after this one" : suggestion.quote === undefined ? "Whole line" : suggestion.quote;
  return (
    <li className="tp-suggestion">
      <div className="tp-suggestion-text">
        <small>Suggested{detached ? " · line reworded" : ""}</small>
        <q>{what}</q>
        <span dir="auto">{suggestion.text}</span>
        {suggestion.reason && <em dir="auto">{suggestion.reason}</em>}
      </div>
      {onAccept && (
        <button type="button" onClick={() => onAccept(suggestion.id)} disabled={detached}>
          Accept
        </button>
      )}
      {onReject && (
        <button type="button" onClick={() => onReject(suggestion.id)}>
          Reject
        </button>
      )}
    </li>
  );
};

/** What was proposed for the current card, each with Accept and Reject; nothing changes in the script until Accept. */
const SuggestionList = ({ suggestions, detached, onAccept, onReject }: { suggestions: CardSuggestion[]; detached: ReadonlySet<string>; onAccept?: (id: string) => void; onReject?: (id: string) => void }) =>
  suggestions.length === 0 ? null : (
    <ul className="tp-suggestions">
      {suggestions.map((suggestion) => (
        <SuggestionItem key={suggestion.id} suggestion={suggestion} detached={detached.has(suggestion.id)} onAccept={onAccept} onReject={onReject} />
      ))}
    </ul>
  );

/** Dots above a card's progress segment: amber for open comments, teal for suggestions. */
const dotClass = (card: TeleprompterCard) => {
  const comments = (card.notes ?? []).some(isOpen);
  const suggestions = (card.suggestions ?? []).length > 0;
  if (comments && suggestions) return "tp-dot-note tp-dot-sug";
  if (comments) return "tp-dot-note";
  if (suggestions) return "tp-dot-sug";
  return undefined;
};

const dotTitle = (card: TeleprompterCard) => {
  const comments = (card.notes ?? []).filter(isOpen).length;
  const suggestions = (card.suggestions ?? []).length;
  return [comments > 0 ? `${comments} open comment${comments === 1 ? "" : "s"}` : "", suggestions > 0 ? `${suggestions} suggestion${suggestions === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ") || undefined;
};

const progressClass = (i: number, index: number) => {
  if (i < index) return "tp-done";
  if (i === index) return "tp-now";
  return undefined;
};

/** Status line for hosts: "Scene 2 · Card 3 / 20". */
export const positionLabel = (cards: TeleprompterCard[], index: number) => {
  const card = cards[index];
  if (index < 0) return "Ready";
  if (!card) return "Done";
  return `${card.label ?? `Scene ${card.scene}`} · Card ${index + 1} / ${cards.length}`;
};

/**
 * The reading surface: instructions, one card at a time with the next one below, progress and end screen.
 * Pure props; hosts own the toolbar, persistence and editing.
 */
export const Teleprompter = ({
  cards,
  index,
  settings,
  acronyms = [],
  keyboard = true,
  direction,
  onIndexChange,
  onEditRequest,
  onAnnotate,
  onNoteOpen,
  onNoteRemove,
  onNoteResolve,
  onCopy,
  onDeleteCard,
  onDeletePhrase,
  onSuggestionAccept,
  onSuggestionReject,
}: {
  cards: TeleprompterCard[];
  /** Capitalised words that are not stress marks (API, AI). */
  acronyms?: readonly string[];
  index: number;
  settings: TeleprompterSettings;
  keyboard?: boolean;
  /** Reading direction of every line; derived from all the cards when left out, never line by line. */
  direction?: TextDirection;
  onIndexChange: (index: number) => void;
  /** Asked to edit the current card (double-click on its text); without it the text is read-only. */
  onEditRequest?: () => void;
  /** Asked to comment on selected words of the current card; without it, selecting words does nothing. */
  onAnnotate?: (range: WordRange) => void;
  /** Asked to open a note (click on a marked word or a listed comment); without it, notes are read-only. */
  onNoteOpen?: (noteId: string) => void;
  /** Asked to delete a comment from the right-click menu; without it the menu has no delete. */
  onNoteRemove?: (noteId: string) => void;
  /** Asked to resolve or reopen a comment; without it the lists and menu have no resolve. */
  onNoteResolve?: (noteId: string, resolved: boolean) => void;
  /** Asked to copy the current card, or one of its phrases (0-based), for pasting to an agent. */
  onCopy?: (phrase?: number) => void;
  /** Asked to delete the current card; hosts keep it restorable. */
  onDeleteCard?: () => void;
  /** Asked to delete one phrase (0-based) of the current card; hosts keep the earlier wording. */
  onDeletePhrase?: (phrase: number) => void;
  /** Asked to accept or reject a suggestion on the current card; without them suggestions are shown read-only. */
  onSuggestionAccept?: (suggestionId: string) => void;
  onSuggestionReject?: (suggestionId: string) => void;
}) => {
  const [step, setStep] = useState({ index, phrase: 0 });
  if (step.index !== index) setStep({ index, phrase: 0 });
  const phrase = step.index === index ? step.phrase : 0;

  const moves = useMemo(() => {
    const goTo = (target: number, targetPhrase = 0) => {
      const card = clampIndex(target, cards.length);
      setStep({ index: card, phrase: targetPhrase });
      onIndexChange(card);
    };
    const lastPhraseOf = (i: number) => phraseCount(cards[i], settings.phrases) - 1;
    return {
      next: () => (phrase < lastPhraseOf(index) ? setStep({ index, phrase: phrase + 1 }) : goTo(index + 1)),
      back: () => (phrase > 0 ? setStep({ index, phrase: phrase - 1 }) : goTo(index - 1, lastPhraseOf(index - 1))),
      nextCard: () => goTo(index + 1),
      backCard: () => goTo(index - 1),
      goTo,
      selectPhrase: (target: number) => setStep({ index, phrase: target }),
    };
  }, [cards, index, phrase, settings.phrases, onIndexChange]);
  useTeleprompterKeys(keyboard, moves);
  useWakeLock();

  const dir = useMemo(() => direction ?? scriptDirection(cards.map((c) => c.text)), [direction, cards]);
  const card = cards[index];
  const following = cards[index + 1];
  const anchored = useMemo(() => anchorNotes(card?.text ?? "", card?.notes ?? []), [card]);
  const marks = useMemo(() => (settings.notes ? wordMarks(anchored.anchored) : NO_MARKS), [anchored, settings.notes]);
  const ranged = useMemo(() => anchorRanges(card?.text ?? "", (card?.suggestions ?? []).flatMap((suggestion) => rangeOf(suggestion) ?? [])), [card]);
  const suggested = useMemo(
    () => (settings.notes ? new Set(ranged.anchored.flatMap(({ range }) => Array.from({ length: range.to - range.from }, (_, i) => range.from + i))) : NO_WORDS),
    [ranged, settings.notes],
  );
  const detachedSuggestions = useMemo(() => new Set(ranged.detached.map((suggestion) => suggestion.id)), [ranged]);
  const marking = { marks, suggested, onOpen: onNoteOpen };
  const stage = useRef<HTMLElement>(null);
  const [selection, setSelection] = useState<SelectionTarget>();
  const canAnnotate = onAnnotate !== undefined && settings.notes;
  useEffect(() => {
    if (!canAnnotate) return;
    const onChange = () => setSelection(readSelection(stage.current));
    document.addEventListener("selectionchange", onChange);
    return () => {
      document.removeEventListener("selectionchange", onChange);
      setSelection(undefined);
    };
  }, [canAnnotate, index]);
  const [menu, setMenu] = useState<MenuTarget>();
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const openMenu = (event: MouseEvent<HTMLElement>) => {
    const word = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-word]") : null;
    const picked = readSelection(stage.current);
    const wordIndex = word ? Number(word.dataset.word) : undefined;
    const scope = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-from]") : null;
    const whole = scope ? { from: Number(scope.dataset.from), to: Number(scope.dataset.to) } : undefined;
    const range = picked?.range ?? (whole && whole.to > whole.from ? whole : undefined);
    const phraseScope = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-phrase]") : null;
    const phrase = phraseScope ? Number(phraseScope.dataset.phrase) : undefined;
    const commentLabel = picked ? "Comment on selection" : settings.phrases ? "Comment on phrase" : "Comment on line";
    const noteId = picked || wordIndex === undefined ? undefined : marks.get(wordIndex)?.noteId;
    const copy = picked ? window.getSelection()?.toString() : undefined;
    if (!range && !onEditRequest && !onCopy && !onDeleteCard) return;
    event.preventDefault();
    setMenu({ x: event.clientX, y: event.clientY, range, commentLabel, phrase, noteId, copy });
  };
  const menuItems = (target: MenuTarget): MenuItem[] => {
    const { range, commentLabel, phrase, noteId, copy } = target;
    const items: MenuItem[] = [];
    if (range && canAnnotate && noteId === undefined) items.push({ label: commentLabel, run: () => onAnnotate?.(range) });
    if (noteId !== undefined && onNoteOpen) items.push({ label: "Edit comment", run: () => onNoteOpen(noteId) });
    if (noteId !== undefined && onNoteResolve) items.push({ label: "Resolve comment", run: () => onNoteResolve(noteId, true) });
    if (noteId !== undefined && onNoteRemove) items.push({ label: "Delete comment", run: () => onNoteRemove(noteId) });
    if (copy) items.push({ label: "Copy", run: () => void navigator.clipboard.writeText(copy) });
    if (onCopy && phrase !== undefined) items.push({ label: "Copy phrase for an AI assistant", run: () => onCopy(phrase) });
    if (onCopy) items.push({ label: "Copy card for an AI assistant", run: () => onCopy() });
    if (onEditRequest) items.push({ label: "Edit line", run: onEditRequest });
    if (onDeletePhrase && phrase !== undefined) items.push({ label: "Delete phrase", run: () => onDeletePhrase(phrase) });
    if (onDeleteCard) items.push({ label: "Delete card", run: onDeleteCard });
    return items;
  };
  const menuList = menu ? menuItems(menu) : [];
  const annotate = () => {
    if (!selection) return;
    onAnnotate?.(selection.range);
    window.getSelection()?.removeAllRanges();
  };
  const style = { "--tp-size": `${settings.size}px` } as CSSProperties;
  return (
    <div className={settings.mirror ? "tp tp-mirror" : "tp"} style={style}>
      <div className="tp-progress">
        {cards.map((c, i) => (
          <button key={i} type="button" className={[progressClass(i, index), settings.notes ? dotClass(c) : undefined].filter(Boolean).join(" ") || undefined} title={settings.notes ? dotTitle(c) : undefined} aria-label={`Go to ${c.label ?? `card ${i + 1}`}`} onClick={() => moves.goTo(i)} />
        ))}
      </div>
      <div className="tp-main">
        {index < 0 && <Intro count={cards.length} phrases={settings.phrases} annotate={canAnnotate} onStart={() => moves.goTo(0)} />}
        {card && (
          <section className="tp-stage" key={index} ref={stage} onContextMenu={openMenu}>
            {settings.phrases ? (
              <PhraseList text={card.text} acronyms={acronyms} current={phrase} onSelect={moves.selectPhrase} onEdit={onEditRequest} dir={dir} marking={marking} />
            ) : (
              <p className={settings.notes ? [`tp-current`, flagClass(marks.size > 0 || anchored.detached.some(isOpen), suggested.size > 0 || ranged.detached.length > 0 || (card.suggestions ?? []).some((s) => rangeOf(s) === undefined))].filter(Boolean).join(" ") : "tp-current"} dir={dir} data-from={0} data-to={cardWords(card.text).length} onDoubleClick={onEditRequest}>
                <CardText text={card.text} acronyms={acronyms} marking={{ ...marking, offset: 0 }} />
              </p>
            )}
            {settings.notes && <SuggestionList suggestions={card.suggestions ?? []} detached={detachedSuggestions} onAccept={onSuggestionAccept} onReject={onSuggestionReject} />}
            {settings.notes && <NoteList anchored={anchored.anchored} detached={anchored.detached} onOpen={onNoteOpen} onResolve={onNoteResolve} />}
            <div className="tp-hold" aria-hidden="true">
              <i />
            </div>
            <div className="tp-next" dir={dir} onClick={following ? () => moves.goTo(index + 1) : undefined}>
              <small>{following ? "Next" : "Last card"}</small>
              {following && <CardText text={settings.phrases ? (cardPhrases(following.text)[0] ?? "") : following.text} acronyms={acronyms} />}
            </div>
          </section>
        )}
        {index >= cards.length && <End />}
      </div>
      {selection && canAnnotate && !menu && <SelectionBar target={selection} onPick={annotate} />}
      {menu && menuList.length > 0 && <ContextMenu x={menu.x} y={menu.y} items={menuList} onClose={closeMenu} />}
    </div>
  );
};
