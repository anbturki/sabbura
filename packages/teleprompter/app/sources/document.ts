import { parseManifest, serializeManifest, type Manifest, type ManifestSource } from "../../src";
import { pageEdits, type ManifestEdit } from "../../src/edits";
import { kalamApi } from "../../src/kalam";

export type ScriptDocument = { manifest: Manifest; revision: number };

/** A store that keeps the whole manifest as one document with a revision; `save` answers undefined when the revision is stale. */
export type DocumentStore = {
  load: () => Promise<ScriptDocument>;
  save: (document: ScriptDocument) => Promise<ScriptDocument | undefined>;
};

const MAX_TRIES = 3;

/** Edits are applied here and saved whole; a save that loses a race reloads and replays the edit, so no one's change is dropped. */
export const documentSource = (store: DocumentStore): ManifestSource => {
  let current: ScriptDocument | undefined;
  const latest = async () => (current ??= await store.load());

  const change = (edit: ManifestEdit) => async (): Promise<Manifest> => {
    for (let tries = 0; tries < MAX_TRIES; tries++) {
      const base = await latest();
      const saved = await store.save({ manifest: edit(base.manifest), revision: base.revision });
      if (saved) {
        current = saved;
        return saved.manifest;
      }
      current = await store.load();
    }
    throw new Error("The script kept changing elsewhere; reload the page and try again.");
  };

  return {
    kind: "document",
    editable: true,
    load: async () => {
      current = await store.load();
      return current.manifest;
    },
    refresh: async () => {
      const fresh = await store.load();
      if (current && fresh.revision === current.revision) return undefined;
      current = fresh;
      return fresh.manifest;
    },
    addVersion: (card, text) => change(pageEdits.addVersion(card, text))(),
    setActive: (card, version) => change(pageEdits.setActive(card, version))(),
    setCardDeleted: (card, deleted) => change(pageEdits.setCardDeleted(card, deleted))(),
    purgeCard: (card) => change(pageEdits.purgeCard(card))(),
    acceptSuggestion: (card, suggestion) => change(pageEdits.acceptSuggestion(card, suggestion))(),
    rejectSuggestion: (card, suggestion) => change(pageEdits.rejectSuggestion(card, suggestion))(),
    addNote: (card, note) => change(pageEdits.addNote(card, note))(),
    updateNote: (card, note, text) => change(pageEdits.updateNote(card, note, text))(),
    resolveNote: (card, note, resolved) => change(pageEdits.resolveNote(card, note, resolved))(),
    removeNote: (card, note) => change(pageEdits.removeNote(card, note))(),
  };
};

/** A script kept in kalam's database, reached through its API at `base`. */
export const kalamSource = (base: string, slug: string): ManifestSource => {
  const api = kalamApi(base);
  const documentOf = (script: { manifest: unknown; revision: number }): ScriptDocument => ({ manifest: parseManifest(script.manifest), revision: script.revision });
  return documentSource({
    load: async () => documentOf(await api.get(slug)),
    save: async ({ manifest, revision }) => {
      const saved = await api.save(slug, JSON.parse(serializeManifest(manifest)), revision);
      return saved && documentOf(saved);
    },
  });
};
