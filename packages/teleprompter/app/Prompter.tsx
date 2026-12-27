import { useEffect, useState } from "react";
import { acronymsOf, cardReference, cardWords, clampIndex, directionOf, DEFAULT_SETTINGS, isLive, positionLabel, Teleprompter, TEXT_SIZE, withoutPhrase, type Manifest, type ManifestCard, type ManifestSource, type TeleprompterSettings, type WordRange } from "../src";
import { ExportMenu } from "./ExportMenu";
import { LineEditor } from "./LineEditor";
import { NoteEditor } from "./NoteEditor";
import { TrashDialog } from "./TrashDialog";

const POLL_MS = 2000;

/** Per-viewer conveniences only (where you were, text size); the page works the same when storage is blocked. */
const viewerStore = (slug: string) => ({
  get<T>(key: string, fallback: T): T {
    try {
      const value = localStorage.getItem(`tp:${slug}:${key}`);
      return value === null ? fallback : (JSON.parse(value) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`tp:${slug}:${key}`, JSON.stringify(value));
    } catch {
      return;
    }
  },
});

const toggleFullscreen = () => {
  const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  request.catch(() => undefined);
};

/** The cards still in the script, each with its place in the full list (deleted cards keep theirs). */
const liveOf = (manifest: Manifest): { card: ManifestCard; at: number }[] => manifest.cards.flatMap((card, at) => (isLive(card) ? [{ card, at }] : []));

type Notice = { text: string; undo?: () => void };

/** A comment being written on selected words, or an existing note being opened. */
type NoteTarget = { range: WordRange } | { noteId: string };

export type PrompterProps = {
  initial: Manifest;
  source: ManifestSource;
  /** The script's name for "Copy card for an AI assistant"; defaults to the manifest's slug. */
  script?: string;
  /** Where "Scripts" in the bar goes; no link when left out. */
  backHref?: string;
};

/** The whole reading page: toolbar, the teleprompter, and the line, comment and trash editors, saving through `source`. */
export const Prompter = ({ initial, source, script, backHref }: PrompterProps) => {
  const store = viewerStore(initial.slug);
  const [manifest, setManifest] = useState(initial);
  const [index, setIndex] = useState(() => clampIndex(store.get("index", -1), liveOf(initial).length));
  const [settings, setSettings] = useState<TeleprompterSettings>(() => ({ ...DEFAULT_SETTINGS, phrases: initial.phrases ?? false, ...store.get("settings", {}) }));
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [trashOpen, setTrashOpen] = useState(false);
  const [noting, setNoting] = useState<NoteTarget>();

  const go = (next: number) => {
    setIndex(next);
    store.set("index", next);
  };
  const update = (patch: Partial<TeleprompterSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    store.set("settings", next);
  };
  const resize = (delta: number) => update({ size: Math.max(TEXT_SIZE.min, Math.min(TEXT_SIZE.max, settings.size + delta)) });

  const live = liveOf(manifest);
  const cards = live.map((entry) => entry.card);
  const card = cards[index];
  const at = live[index]?.at ?? -1;
  const deleted = manifest.cards.flatMap((entry, position) => (isLive(entry) ? [] : [{ card: entry, at: position }]));
  const say = (text: string, undo?: () => void) => setNotice({ text, undo });
  const suggestedCount = cards.reduce((count, entry) => count + entry.suggestions.length, 0);
  const goToSuggestion = () => {
    const after = cards.findIndex((entry, i) => i > index && entry.suggestions.length > 0);
    const target = after >= 0 ? after : cards.findIndex((entry) => entry.suggestions.length > 0);
    if (target >= 0) go(target);
  };
  const openEditor = () => {
    if (!card) return;
    if (!source.editable) {
      say("Read-only page: run the teleprompter server to change lines.");
      return;
    }
    setEditing(true);
  };
  const switchVersion = async (delta: number) => {
    if (!card || !source.editable) return;
    const target = card.active + delta;
    if (target < 0 || target >= card.versions.length) return;
    setManifest(await source.setActive(at, target));
  };

  useEffect(() => {
    if (!source.refresh || editing || noting) return;
    const timer = setInterval(() => {
      source.refresh?.().then(
        (changed) => {
          if (!changed) return;
          setManifest(changed);
          go(clampIndex(index, liveOf(changed).length));
        },
        () => undefined,
      );
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [editing, noting, index]);

  const apply = async (work: () => Promise<Manifest>): Promise<Manifest | undefined> => {
    try {
      const updated = await work();
      setManifest(updated);
      return updated;
    } catch (cause) {
      say(cause instanceof Error ? cause.message : String(cause));
      return undefined;
    }
  };

  const deleteCurrentCard = async () => {
    const target = at;
    const updated = await apply(() => source.setCardDeleted(target, true));
    if (!updated) return;
    go(clampIndex(index, liveOf(updated).length - 1));
    say("Card deleted", () => void apply(() => source.setCardDeleted(target, false)));
  };
  const deletePhrase = async (phrase: number) => {
    if (!card) return;
    const before = card.active;
    const wording = withoutPhrase(card.text, phrase);
    const updated = await apply(() => source.addVersion(at, wording));
    if (updated) say("Phrase deleted; the earlier wording is kept", () => void apply(() => source.setActive(at, before)));
  };
  const copyForAssistant = async (phrase?: number) => {
    const reference = cardReference(manifest, script ?? manifest.slug, at, phrase);
    await navigator.clipboard.writeText(reference);
    say(phrase === undefined ? "Card copied for an AI assistant" : "Phrase copied for an AI assistant");
  };
  const noteBeingEdited = noting && "noteId" in noting ? card?.notes.find((note) => note.id === noting.noteId) : undefined;
  const newQuote = card && noting && "range" in noting ? cardWords(card.text).slice(noting.range.from, noting.range.to).join(" ") : undefined;
  const quote = noteBeingEdited?.quote ?? newQuote;
  const saveNote = async (text: string) => {
    if (noteBeingEdited) setManifest(await source.updateNote(at, noteBeingEdited.id, text));
    else if (noting && "range" in noting) setManifest(await source.addNote(at, { ...noting.range, note: text }));
  };
  const resolveNoteBeingEdited = async () => {
    if (noteBeingEdited) setManifest(await source.resolveNote(at, noteBeingEdited.id, noteBeingEdited.resolvedAt === undefined));
  };
  const removeNote = async () => {
    if (noteBeingEdited) setManifest(await source.removeNote(at, noteBeingEdited.id));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (editing || noting || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA"].includes(event.target.tagName)) return;
      if (event.key === "e") {
        event.preventDefault();
        openEditor();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <div className="app">
      <div className="bar">
        <span>
          {backHref !== undefined && (
            <a className="back" href={backHref}>
              Scripts
            </a>
          )}
          {positionLabel(cards, index)}
        </span>
        <div className="tools">
          {card && card.versions.length > 1 && (
            <span className="versions" aria-label="Line version">
              <button type="button" disabled={card.active === 0} onClick={() => void switchVersion(-1)}>
                ‹
              </button>
              v{card.active + 1}/{card.versions.length}
              <button type="button" disabled={card.active === card.versions.length - 1} onClick={() => void switchVersion(1)}>
                ›
              </button>
            </span>
          )}
          {card && (
            <button type="button" onClick={openEditor}>
              Edit line
            </button>
          )}
          {card && (
            <button type="button" onClick={() => void copyForAssistant()}>
              Copy card
            </button>
          )}
          {suggestedCount > 0 && (
            <button type="button" onClick={goToSuggestion}>
              Suggestions ({suggestedCount})
            </button>
          )}
          {deleted.length > 0 && (
            <button type="button" onClick={() => setTrashOpen(true)}>
              Deleted ({deleted.length})
            </button>
          )}
          <ExportMenu manifest={manifest} />
          <button type="button" onClick={() => go(clampIndex(index - 1, cards.length))}>Prev card</button>
          <button type="button" onClick={() => go(clampIndex(index + 1, cards.length))}>Next card</button>
          <button type="button" onClick={() => resize(-TEXT_SIZE.step)}>A-</button>
          <button type="button" onClick={() => resize(TEXT_SIZE.step)}>A+</button>
          <button type="button" aria-pressed={settings.phrases} onClick={() => update({ phrases: !settings.phrases })}>Phrases</button>
          <button type="button" aria-pressed={settings.notes} onClick={() => update({ notes: !settings.notes })}>Notes</button>
          <button type="button" aria-pressed={settings.mirror} onClick={() => update({ mirror: !settings.mirror })}>Mirror</button>
          <button type="button" onClick={toggleFullscreen}>Full screen</button>
          <button type="button" onClick={() => go(-1)}>Restart</button>
        </div>
      </div>
      {notice && (
        <p className="notice" onClick={() => setNotice(undefined)}>
          {notice.text}
          {notice.undo && (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                notice.undo?.();
                setNotice(undefined);
              }}
            >
              Undo
            </button>
          )}
        </p>
      )}
      <div className="surface">
        <Teleprompter
          cards={cards}
          acronyms={acronymsOf(manifest)}
          direction={directionOf(manifest)}
          index={index}
          settings={settings}
          keyboard={!editing && !noting}
          onIndexChange={go}
          onEditRequest={openEditor}
          onAnnotate={source.editable ? (range) => setNoting({ range }) : undefined}
          onNoteOpen={source.editable ? (noteId) => setNoting({ noteId }) : undefined}
          onNoteRemove={source.editable ? (noteId) => void apply(() => source.removeNote(at, noteId)) : undefined}
          onNoteResolve={source.editable ? (noteId, resolved) => void apply(() => source.resolveNote(at, noteId, resolved)) : undefined}
          onCopy={(phrase) => void copyForAssistant(phrase)}
          onDeleteCard={source.editable ? () => void deleteCurrentCard() : undefined}
          onSuggestionAccept={source.editable ? (id) => void apply(() => source.acceptSuggestion(at, id)) : undefined}
          onSuggestionReject={source.editable ? (id) => void apply(() => source.rejectSuggestion(at, id)) : undefined}
          onDeletePhrase={source.editable ? (phrase) => void deletePhrase(phrase) : undefined}
        />
      </div>
      {editing && card && (
        <LineEditor
          key={`${at}:${card.versions.length}`}
          card={card}
          dir={directionOf(manifest)}
          title={positionLabel(cards, index)}
          onSave={async (text) => setManifest(await source.addVersion(at, text))}
          onUse={async (version) => setManifest(await source.setActive(at, version))}
          onClose={() => setEditing(false)}
        />
      )}
      {trashOpen && (
        <TrashDialog
          deleted={deleted}
          dir={directionOf(manifest)}
          onRestore={(position) => void apply(() => source.setCardDeleted(position, false))}
          onPurge={(position) => void apply(() => source.purgeCard(position))}
          onClose={() => setTrashOpen(false)}
        />
      )}
      {noting && quote !== undefined && (
        <NoteEditor
          key={noteBeingEdited?.id ?? "new"}
          quote={quote}
          initial={noteBeingEdited?.note ?? ""}
          saved={noteBeingEdited !== undefined}
          resolved={noteBeingEdited?.resolvedAt !== undefined}
          onResolve={resolveNoteBeingEdited}
          dir={directionOf(manifest)}
          onSave={saveNote}
          onRemove={removeNote}
          onClose={() => setNoting(undefined)}
        />
      )}
    </div>
  );
};
