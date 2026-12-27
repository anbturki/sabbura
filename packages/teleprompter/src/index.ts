export { Teleprompter, positionLabel, clampIndex, TEXT_SIZE, DEFAULT_SETTINGS, type TeleprompterCard, type TeleprompterSettings } from "./Teleprompter";
export { useTeleprompterKeys, useWakeLock } from "./hooks";
export { cardWords, LTR, phrases, withoutPhrase, RTL, scriptDirection, segments, TEXT_DIRECTIONS, textDirection, type Segment, type TextDirection } from "./text";
export {
  acronymsOf,
  acceptSuggestion,
  addCard,
  addNote,
  addVersion,
  deleteCard,
  capsWords,
  directionOf,
  isLive,
  liveCards,
  parseManifest,
  rejectSuggestion,
  removeCard,
  removeNote,
  restoreCard,
  serializeManifest,
  setActiveVersion,
  setNoteResolved,
  updateNote,
  type CardVersion,
  type Manifest,
  type ManifestCard,
  type NewNote,
} from "./manifest";
export { anchorNotes, isOpen, wordMarks, type AnchoredNote, type AnchoredNotes, type CardNote, type WordMark, type WordRange } from "./notes";
export { SOURCE_KINDS, type ManifestSource, type SourceKind } from "./source";
export { EXPORT_FORMATS, MARKDOWN, PDF, scriptMarkdown, scriptPrintHtml, type ExportFormat, type ExportOptions } from "./export";
export { INSERT, REPLACE, SUGGESTION_KINDS, type CardSuggestion, type SuggestionKind } from "./suggestions";
export { cardReference } from "./agent";
export { isSlug, scriptInfo, scriptsText, type ScriptInfo } from "./scripts";
