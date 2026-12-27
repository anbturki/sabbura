import { describe, expect, test } from "bun:test";
import { applyOps, readCards, type Op } from "./agent";
import { acceptSuggestion, addSuggestion, parseManifest, rejectSuggestion, serializeManifest } from "./manifest";
import { replaceWords } from "./text";

const AT = "2026-10-17T00:00:00Z";
const base = () => parseManifest({ slug: "demo", title: "Demo", cards: [{ scene: 1, label: "1.1", text: "Say it slowly / then pause // and finish strong" }, { scene: 1, label: "1.2", text: "Second line" }] });
const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};
const run = (ops: Op[], from = base()) => applyOps(from, ops, ids(), AT).manifest;

describe("replaceWords", () => {
  test("swaps a run of words and keeps pause marks and spacing", () => {
    expect(replaceWords("Say it slowly / then pause // and finish strong", 3, 5, "wait")).toBe("Say it slowly / wait // and finish strong");
    expect(replaceWords("A B C", 0, 3, "Z")).toBe("Z");
    expect(replaceWords("A B C", 1, 2, "X Y")).toBe("A X Y C");
  });
});

describe("suggestions", () => {
  test("a suggestion changes nothing until it is accepted", () => {
    const suggested = run([{ op: "suggest", card: 0, quote: "then pause", text: "hold on", reason: "punchier" }]);
    expect(suggested.cards[0]?.text).toBe("Say it slowly / then pause // and finish strong");
    expect(suggested.cards[0]?.suggestions[0]).toMatchObject({ id: "s1", kind: "replace", quote: "then pause", text: "hold on", reason: "punchier" });
  });

  test("accept_suggestion applies it exactly like the Accept button", () => {
    const suggested = run([{ op: "suggest", card: 0, quote: "then pause", text: "hold on" }, { op: "suggest_card", card: 1, text: "A bridge" }]);
    const { manifest: done, report } = applyOps(suggested, [{ op: "accept_suggestion", id: "s1" }, { op: "accept_suggestion", id: "s2" }], ids(), AT);
    expect(report).toEqual(["s1 accepted", "s2 accepted"]);
    expect(done.cards.map((card) => card.text)).toEqual(["Say it slowly / hold on // and finish strong", "Second line", "A bridge"]);
    expect(done.cards.every((card) => card.suggestions.length === 0)).toBe(true);
    expect(() => applyOps(done, [{ op: "accept_suggestion", id: "s1" }], ids(), AT)).toThrow("no suggestion s1");
  });

  test("accepting replaces just the quoted words as a new version and removes the suggestion", () => {
    const suggested = run([{ op: "suggest", card: 0, quote: "then pause", text: "hold on" }]);
    const accepted = acceptSuggestion(suggested, 0, "s1", AT);
    expect(accepted.cards[0]?.text).toBe("Say it slowly / hold on // and finish strong");
    expect(accepted.cards[0]?.versions).toHaveLength(2);
    expect(accepted.cards[0]?.suggestions).toEqual([]);
  });

  test("a suggestion without a quote replaces the whole line", () => {
    const accepted = acceptSuggestion(run([{ op: "suggest", card: 1, text: "A better second line" }]), 1, "s1", AT);
    expect(accepted.cards[1]?.text).toBe("A better second line");
  });

  test("a suggested card is added after its card when accepted", () => {
    const accepted = acceptSuggestion(run([{ op: "suggest_card", card: 0, text: "A bridge line" }]), 0, "s1", AT);
    expect(accepted.cards.map((card) => card.text)).toEqual(["Say it slowly / then pause // and finish strong", "A bridge line", "Second line"]);
    expect(accepted.cards[0]?.suggestions).toEqual([]);
  });

  test("rejecting or withdrawing drops it; an unknown quote or id is an error", () => {
    const suggested = run([{ op: "suggest", card: 1, text: "x" }]);
    expect(rejectSuggestion(suggested, 1, "s1").cards[1]?.suggestions).toEqual([]);
    expect(run([{ op: "withdraw_suggestion", id: "s1" }], suggested).cards[1]?.suggestions).toEqual([]);
    expect(() => run([{ op: "suggest", card: 0, quote: "nope", text: "x" }])).toThrow('"nope" is not in card 0');
    expect(() => addSuggestion(base(), 0, { kind: "replace", text: "  " }, "s1", AT)).toThrow("cannot be empty");
  });

  test("accepting a suggestion whose words were reworded away is refused", () => {
    const suggested = run([{ op: "suggest", card: 0, quote: "then pause", text: "hold on" }]);
    const reworded = run([{ op: "edit_line", card: 0, text: "Something else entirely" }], suggested);
    expect(() => acceptSuggestion(reworded, 0, "s1", AT)).toThrow("no longer in the line");
  });

  test("suggestions survive a write and read, and read can list them", () => {
    const suggested = run([{ op: "suggest", card: 0, quote: "finish strong", text: "end well", reason: "tone" }]);
    expect(parseManifest(JSON.parse(serializeManifest(suggested))).cards[0]?.suggestions[0]?.text).toBe("end well");
    expect(readCards(suggested, { suggestions: true })).toBe('1 of 2 cards\n#0 [1.1] Say it slowly / then pause // and finish strong (1 suggested)\n  s1 "finish strong" -> end well (tone)');
  });
});
