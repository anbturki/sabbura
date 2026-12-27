import { describe, expect, test } from "bun:test";
import { applyOps, cardReference, commentsText, findComments, listComments, readCards, type Op } from "./agent";
import { parseManifest } from "./manifest";

const manifest = () =>
  parseManifest({
    slug: "demo",
    title: "Demo",
    cards: [
      { scene: 1, label: "1.1", text: "Say it slowly / then pause // and finish strong" },
      { scene: 1, label: "1.2", text: "A second line to read" },
    ],
  });
const AT = "2026-10-17T00:00:00Z";
const ids = () => {
  let n = 0;
  return () => `id${++n}`;
};
const run = (ops: Op[], from = manifest()) => applyOps(from, ops, ids(), AT);

describe("agent operations", () => {
  test("a comment on a quote lands on those words; none given means the whole line", () => {
    const { manifest: done, report } = run([
      { op: "comment", card: 0, quote: "then pause", text: "breathe" },
      { op: "comment", card: 1, text: "too flat" },
    ]);
    expect(report).toEqual(["#0 comment id1", "#1 comment id2"]);
    expect(done.cards[0]?.notes[0]).toMatchObject({ quote: "then pause", note: "breathe" });
    expect(done.cards[1]?.notes[0]?.quote).toBe("A second line to read");
  });

  test("a quote that is not in the card rejects the whole call and saves nothing", () => {
    const before = manifest();
    expect(() => run([{ op: "comment", card: 0, quote: "nope", text: "x" }], before)).toThrow('edit 1 (comment): "nope" is not in card 0');
    expect(before.cards[0]?.notes).toEqual([]);
  });

  test("the nth occurrence picks the repeated words", () => {
    const repeated = parseManifest({ slug: "d", title: "D", cards: [{ scene: 1, text: "go go go" }] });
    const { manifest: done } = run([{ op: "comment", card: 0, quote: "go", occurrence: 3, text: "x" }], repeated);
    expect(done.cards[0]?.notes[0]).toMatchObject({ from: 2, to: 3 });
  });

  test("edit, resolve, reopen and delete work by comment id across cards", () => {
    const { manifest: commented } = run([{ op: "comment", card: 1, quote: "second", text: "a" }]);
    const resolved = applyOps(commented, [{ op: "edit_comment", id: "id1", text: "b" }, { op: "resolve", id: "id1" }], ids(), AT).manifest;
    expect(resolved.cards[1]?.notes[0]).toMatchObject({ note: "b", resolvedAt: AT });
    expect(applyOps(resolved, [{ op: "reopen", id: "id1" }], ids(), AT).manifest.cards[1]?.notes[0]?.resolvedAt).toBeUndefined();
    expect(applyOps(resolved, [{ op: "delete_comment", id: "id1" }], ids(), AT).manifest.cards[1]?.notes).toEqual([]);
  });

  test("edit_line adds a version, and the same text changes nothing", () => {
    expect(run([{ op: "edit_line", card: 1, text: "Another line" }]).report).toEqual(["#1 now v2"]);
    expect(run([{ op: "edit_line", card: 1, text: "A second line to read" }]).report).toEqual(["#1 unchanged"]);
  });
});

describe("card operations", () => {
  test("add_card inserts after a card or at the end, in the neighbour's scene", () => {
    const { manifest: done, report } = run([{ op: "add_card", text: " Middle ", after: 0, label: "1.x" }, { op: "add_card", text: "Last" }]);
    expect(report).toEqual(["added #1", "added #3"]);
    expect(done.cards.map((card) => card.text)).toEqual(["Say it slowly / then pause // and finish strong", "Middle", "A second line to read", "Last"]);
    expect(done.cards[1]).toMatchObject({ label: "1.x", scene: 1, notes: [] });
  });

  test("delete_card hides a card without shifting numbers, restore brings it back, purge removes it", () => {
    const { manifest: commented } = run([{ op: "comment", card: 0, text: "x" }]);
    const { manifest: hidden } = applyOps(commented, [{ op: "delete_card", card: 0 }], ids(), AT);
    expect(hidden.cards.map((card) => card.label)).toEqual(["1.1", "1.2"]);
    expect(hidden.cards[0]?.deletedAt).toBe(AT);
    expect(readCards(hidden)).toBe("1 of 2 cards, 1 deleted\n#1 [1.2] A second line to read");
    expect(readCards(hidden, { deleted: true })).toContain("#0 [1.1] Say it slowly / then pause // and finish strong (deleted, 1 open)");
    expect(listComments(hidden)).toBe("no open comments");
    expect(applyOps(hidden, [{ op: "restore_card", card: 0 }], ids(), AT).manifest.cards[0]?.deletedAt).toBeUndefined();
    expect(applyOps(hidden, [{ op: "purge_card", card: 0 }], ids(), AT).manifest.cards.map((card) => card.label)).toEqual(["1.2"]);
  });

  test("the last live card cannot be deleted or purged", () => {
    const { manifest: hidden } = applyOps(manifest(), [{ op: "delete_card", card: 0 }], ids(), AT);
    expect(() => applyOps(hidden, [{ op: "delete_card", card: 1 }], ids(), AT)).toThrow("at least one card");
    expect(() => applyOps(hidden, [{ op: "purge_card", card: 1 }], ids(), AT)).toThrow("at least one card");
  });

  test("use_version switches the wording to read, 1-based", () => {
    const { manifest: edited } = run([{ op: "edit_line", card: 1, text: "Another line" }]);
    const { manifest: back, report } = applyOps(edited, [{ op: "use_version", card: 1, version: 1 }], ids(), AT);
    expect(report).toEqual(["#1 reading v1"]);
    expect(back.cards[1]?.text).toBe("A second line to read");
    expect(() => applyOps(edited, [{ op: "use_version", card: 1, version: 9 }], ids(), AT)).toThrow();
  });

  test("read shows which version a line is on", () => {
    const { manifest: edited } = run([{ op: "edit_line", card: 1, text: "Another line" }]);
    expect(readCards(edited, { from: 1 })).toBe("1 of 2 cards\n#1 [1.2] Another line (v2/2)");
  });
});

describe("agent reads", () => {
  const commented = () =>
    run([
      { op: "comment", card: 0, quote: "pause", text: "slow" },
      { op: "comment", card: 1, text: "flat" },
      { op: "resolve", id: "id2" },
    ]).manifest;

  test("list shows open comments under their line, resolved only when asked", () => {
    expect(listComments(commented())).toBe('#0 [1.1] Say it slowly / then pause // and finish strong\n  id1 "pause": slow');
    expect(listComments(commented(), { status: "resolved" })).toContain('id2 "A second line to read": flat');
    expect(listComments(manifest())).toBe("no open comments");
  });

  test("quote context is one short row per comment, with no line text", () => {
    expect(listComments(commented(), { context: "quote" })).toBe('#0 [1.1] id1 "pause": slow');
  });

  test("query finds comments by their text, quote or line, case-insensitively", () => {
    const m = run([
      { op: "comment", card: 0, quote: "pause", text: "Slow down" },
      { op: "comment", card: 1, text: "flat" },
    ]).manifest;
    expect(findComments(m, { query: "SLOW" }).map((hit) => hit.note.id)).toEqual(["id1"]);
    expect(findComments(m, { query: "second line" }).map((hit) => hit.note.id)).toEqual(["id2"]);
    expect(findComments(m, { query: "nothing here" })).toEqual([]);
  });

  test("limit and offset page the result and say how to get the rest", () => {
    const m = run([
      { op: "comment", card: 0, quote: "Say", text: "a" },
      { op: "comment", card: 0, quote: "pause", text: "b" },
      { op: "comment", card: 1, text: "c" },
    ]).manifest;
    const hits = findComments(m);
    expect(commentsText(hits, { context: "quote", limit: 2 })).toBe('#0 [1.1] id1 "Say": a\n#0 [1.1] id2 "pause": b\n+1 more (offset 2)');
    expect(commentsText(hits, { context: "quote", limit: 2, offset: 2 })).toBe('#1 [1.2] id3 "A second line to read": c');
  });

  test("comments from several scripts carry their script name", () => {
    const hits = findComments(commented(), {}, "intro");
    expect(commentsText(hits, { context: "quote" })).toBe('intro #0 [1.1] id1 "pause": slow');
  });

  test("read can search by text and gives a range of lines with open-comment counts", () => {
    expect(readCards(commented(), { query: "SECOND" })).toBe("1 of 2 cards\n#1 [1.2] A second line to read");
    expect(readCards(commented(), { from: 0, to: 0 })).toBe("1 of 2 cards\n#0 [1.1] Say it slowly / then pause // and finish strong (1 open)");
    expect(readCards(commented(), { limit: 1 })).toContain("+1 more");
  });

  test("a card reference carries script, card, phrase and open comments for pasting", () => {
    expect(cardReference(commented(), "intro", 0, 1)).toBe(
      'script: intro\ncard: #0 [1.1]\nphrase 2/3: then pause\ntext: Say it slowly / then pause // and finish strong\ncomments:\n  id1 "pause": slow',
    );
    expect(cardReference(commented(), "intro", 1)).toBe("script: intro\ncard: #1 [1.2]\ntext: A second line to read");
  });
});
