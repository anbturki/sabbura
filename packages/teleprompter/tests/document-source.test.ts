import { expect, test } from "bun:test";
import { documentSource, type DocumentStore, type ScriptDocument } from "../app/sources/document";
import { addVersion, parseManifest } from "../src/manifest";

const memoryStore = (initial: ScriptDocument) => {
  let stored = initial;
  const store: DocumentStore = {
    load: async () => stored,
    save: async ({ manifest, revision }) => {
      if (revision !== stored.revision) return undefined;
      stored = { manifest, revision: revision + 1 };
      return stored;
    },
  };
  return { store, current: () => stored, writeElsewhere: (next: ScriptDocument) => (stored = next) };
};

const manifest = parseManifest({ slug: "demo", title: "Demo", cards: [{ scene: 1, label: "1", text: "one" }, { scene: 1, label: "2", text: "two" }] });

test("an edit saves the whole script and bumps the revision", async () => {
  const memory = memoryStore({ manifest, revision: 1 });
  const source = documentSource(memory.store);
  await source.load();
  const saved = await source.addVersion(0, "one again");
  expect(saved.cards[0]?.text).toBe("one again");
  expect(memory.current().revision).toBe(2);
});

test("an edit that loses a race replays on the newer script, keeping both changes", async () => {
  const memory = memoryStore({ manifest, revision: 1 });
  const source = documentSource(memory.store);
  await source.load();
  memory.writeElsewhere({ manifest: addVersion(manifest, 1, "two from the MCP", "2026-10-24T00:00:00Z"), revision: 2 });

  const saved = await source.addVersion(0, "one from the page");
  expect(saved.cards.map((card) => card.text)).toEqual(["one from the page", "two from the MCP"]);
  expect(memory.current().revision).toBe(3);
});

test("refresh reports a change made elsewhere once, then nothing", async () => {
  const memory = memoryStore({ manifest, revision: 1 });
  const source = documentSource(memory.store);
  await source.load();
  expect(await source.refresh?.()).toBeUndefined();
  memory.writeElsewhere({ manifest: addVersion(manifest, 0, "changed", "2026-10-24T00:00:00Z"), revision: 2 });
  expect((await source.refresh?.())?.cards[0]?.text).toBe("changed");
  expect(await source.refresh?.()).toBeUndefined();
});
