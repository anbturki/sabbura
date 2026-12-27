import type { Manifest, NewNote } from "./manifest";

/** Where the page gets its manifest and sends edits: the local server (edits saved to the file), a built page (read-only), or a document store such as kalam's database. */
export const SOURCE_KINDS = ["server", "embedded", "document"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export type ManifestSource = {
  kind: SourceKind;
  editable: boolean;
  load: () => Promise<Manifest>;
  /** The manifest if it changed since the last load or refresh (an edit made elsewhere), else undefined. */
  refresh?: () => Promise<Manifest | undefined>;
  addVersion: (card: number, text: string) => Promise<Manifest>;
  setActive: (card: number, version: number) => Promise<Manifest>;
  setCardDeleted: (card: number, deleted: boolean) => Promise<Manifest>;
  purgeCard: (card: number) => Promise<Manifest>;
  acceptSuggestion: (card: number, suggestion: string) => Promise<Manifest>;
  rejectSuggestion: (card: number, suggestion: string) => Promise<Manifest>;
  addNote: (card: number, note: NewNote) => Promise<Manifest>;
  updateNote: (card: number, note: string, text: string) => Promise<Manifest>;
  resolveNote: (card: number, note: string, resolved: boolean) => Promise<Manifest>;
  removeNote: (card: number, note: string) => Promise<Manifest>;
};
