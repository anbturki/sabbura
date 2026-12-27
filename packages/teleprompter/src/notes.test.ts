import { describe, expect, test } from "bun:test";
import { scriptMarkdown, scriptPrintHtml } from "./export";
import { addNote, addVersion, deleteCard, parseManifest, removeNote, restoreCard, serializeManifest, setNoteResolved, updateNote } from "./manifest";
import { scriptInfo } from "./scripts";
import { withoutPhrase } from "./text";
import { anchorNotes } from "./notes";

const base = () => parseManifest({ slug: "demo", title: "Demo", cards: [{ scene: 1, label: "1.1", text: "Say it slowly / then pause // and finish strong" }] });
const AT = "2026-10-17T00:00:00Z";

describe("notes", () => {
  test("a note stores the words it covers, pause marks not counted", () => {
    const manifest = addNote(base(), 0, { from: 3, to: 5, note: " slow down " }, "n1", AT);
    expect(manifest.cards[0]?.notes[0]).toMatchObject({ id: "n1", quote: "then pause", note: "slow down" });
  });

  test("a range outside the line is refused", () => {
    expect(() => addNote(base(), 0, { from: 5, to: 99 }, "n1", AT)).toThrow();
    expect(() => addNote(base(), 0, { from: 2, to: 2 }, "n1", AT)).toThrow();
  });

  test("update and remove work by id; empty text leaves a highlight", () => {
    const added = addNote(base(), 0, { from: 0, to: 1, note: "calm" }, "n1", AT);
    const cleared = updateNote(added, 0, "n1", "  ");
    expect(cleared.cards[0]?.notes[0]?.note).toBeUndefined();
    expect(removeNote(cleared, 0, "n1").cards[0]?.notes).toEqual([]);
    expect(() => removeNote(cleared, 0, "missing")).toThrow();
  });

  test("a note follows its words when the line is reworded, and detaches when they are gone", () => {
    const noted = addNote(base(), 0, { from: 3, to: 5, note: "x" }, "n1", AT);
    const moved = addVersion(noted, 0, "First, then pause / say it slowly", AT).cards[0];
    expect(moved && anchorNotes(moved.text, moved.notes).anchored[0]?.range).toEqual({ from: 1, to: 3 });
    const gone = addVersion(noted, 0, "A completely new line", AT).cards[0];
    expect(gone && anchorNotes(gone.text, gone.notes).detached).toHaveLength(1);
  });

  test("resolving and reopening a comment survives a write and read", () => {
    const added = addNote(base(), 0, { from: 0, to: 1, note: "calm" }, "n1", AT);
    const resolved = parseManifest(JSON.parse(serializeManifest(setNoteResolved(added, 0, "n1", AT))));
    expect(resolved.cards[0]?.notes[0]?.resolvedAt).toBe(AT);
    expect(setNoteResolved(resolved, 0, "n1").cards[0]?.notes[0]?.resolvedAt).toBeUndefined();
  });

  test("notes survive a write and read, and an unannotated card stays plain", () => {
    const annotated = addNote(base(), 0, { from: 0, to: 2, note: "calm" }, "n1", AT);
    expect(parseManifest(JSON.parse(serializeManifest(annotated))).cards[0]?.notes).toEqual(annotated.cards[0]?.notes);
    expect(JSON.parse(serializeManifest(base())).cards[0]).toEqual({ scene: 1, label: "1.1", text: "Say it slowly / then pause // and finish strong" });
  });
});

describe("export", () => {
  const annotated = addNote(addNote(base(), 0, { from: 0, to: 2, note: "calm" }, "n1", AT), 0, { from: 6, to: 8 }, "n2", AT);

  test("Markdown marks words and lists comments only when asked", () => {
    const withNotes = scriptMarkdown(annotated, { notes: true });
    expect(withNotes).toContain("<mark>Say</mark> <mark>it</mark> slowly / then pause // and <mark>finish</mark>");
    expect(withNotes).toContain('- Comment on "Say it": calm');
    expect(scriptMarkdown(annotated)).not.toContain("<mark>");
    expect(scriptMarkdown(annotated)).not.toContain("Comment on");
  });

  test("a resolved comment is left out of the export", () => {
    const resolved = setNoteResolved(annotated, 0, "n1", AT);
    const markdown = scriptMarkdown(resolved, { notes: true });
    expect(markdown).not.toContain("<mark>Say</mark>");
    expect(markdown).not.toContain("calm");
    expect(markdown).toContain("<mark>finish</mark>");
  });

  test("the print document follows the same switch", () => {
    expect(scriptPrintHtml(annotated, { notes: true })).toContain("<mark>Say</mark>");
    expect(scriptPrintHtml(annotated)).not.toContain("<mark>Say</mark>");
  });
});

describe("phrases and cards", () => {
  test("deleting a phrase takes one pause mark with it", () => {
    expect(withoutPhrase("A / B // C", 0)).toBe("B // C");
    expect(withoutPhrase("A / B // C", 1)).toBe("A / C");
    expect(withoutPhrase("A / B // C", 2)).toBe("A / B");
    expect(() => withoutPhrase("Only one", 0)).toThrow("at least one phrase");
    expect(() => withoutPhrase("A / B", 5)).toThrow("no phrase 5");
  });

  test("a deleted card is hidden from exports and the script list, and keeps its place", () => {
    const two = parseManifest({ slug: "d", title: "D", cards: [{ scene: 1, label: "1", text: "First" }, { scene: 1, label: "2", text: "Second" }] });
    const hidden = deleteCard(two, 0, AT);
    expect(scriptMarkdown(hidden)).not.toContain("First");
    expect(scriptMarkdown(hidden)).toContain("Second");
    expect(scriptInfo(hidden, "d", new Date(AT)).cards).toBe(1);
    expect(parseManifest(JSON.parse(serializeManifest(hidden))).cards[0]?.deletedAt).toBe(AT);
    expect(restoreCard(hidden, 0).cards[0]?.deletedAt).toBeUndefined();
  });
});
