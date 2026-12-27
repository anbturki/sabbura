import {
  acceptSuggestion,
  addNote,
  addVersion,
  deleteCard,
  rejectSuggestion,
  removeCard,
  removeNote,
  restoreCard,
  setActiveVersion,
  setNoteResolved,
  updateNote,
  type Manifest,
  type NewNote,
} from "./manifest";

export type ManifestEdit = (manifest: Manifest) => Manifest;

const now = () => new Date().toISOString();
const newId = () => crypto.randomUUID().slice(0, 8);

/** One edit per page action, so every place a script is stored changes it the same way. */
export const pageEdits = {
  addVersion: (card: number, text: string): ManifestEdit => (manifest) => addVersion(manifest, card, text, now()),
  setActive: (card: number, version: number): ManifestEdit => (manifest) => setActiveVersion(manifest, card, version),
  setCardDeleted: (card: number, deleted: boolean): ManifestEdit => (manifest) => (deleted ? deleteCard(manifest, card, now()) : restoreCard(manifest, card)),
  purgeCard: (card: number): ManifestEdit => (manifest) => removeCard(manifest, card),
  acceptSuggestion: (card: number, suggestion: string): ManifestEdit => (manifest) => acceptSuggestion(manifest, card, suggestion, now()),
  rejectSuggestion: (card: number, suggestion: string): ManifestEdit => (manifest) => rejectSuggestion(manifest, card, suggestion),
  addNote: (card: number, note: NewNote): ManifestEdit => (manifest) => addNote(manifest, card, note, newId(), now()),
  updateNote: (card: number, note: string, text: string): ManifestEdit => (manifest) => updateNote(manifest, card, note, text),
  resolveNote: (card: number, note: string, resolved: boolean): ManifestEdit => (manifest) => setNoteResolved(manifest, card, note, resolved ? now() : undefined),
  removeNote: (card: number, note: string): ManifestEdit => (manifest) => removeNote(manifest, card, note),
};
