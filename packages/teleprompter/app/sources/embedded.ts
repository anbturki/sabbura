import { parseManifest, type ManifestSource } from "../../src";

const READ_ONLY = "This page was built from the manifest and cannot save; run the teleprompter server to edit lines or notes.";

/** A page built by scripts/build.ts: the manifest is inlined, so it works offline on a phone but cannot save. */
export const embeddedSource = (raw: unknown): ManifestSource => {
  const manifest = parseManifest(raw);
  const refuse = () => Promise.reject(new Error(READ_ONLY));
  return { kind: "embedded", editable: false, load: () => Promise.resolve(manifest), addVersion: refuse, setActive: refuse, setCardDeleted: refuse, purgeCard: refuse, acceptSuggestion: refuse, rejectSuggestion: refuse, addNote: refuse, updateNote: refuse, resolveNote: refuse, removeNote: refuse };
};
