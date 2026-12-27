import { describe, expect, test } from "bun:test";
import { addVersion, parseManifest, scriptMarkdown, scriptPrintHtml, serializeManifest, setActiveVersion } from "../src";

const AT = "2026-10-16T12:00:00.000Z";
const plain = { slug: "demo", title: "Demo", cards: [{ scene: 1, label: "1.1", text: "first line / second part" }, { scene: 1, text: "another" }] };

describe("parseManifest", () => {
  test("a card with only text becomes its own first, active version", () => {
    const card = parseManifest(plain).cards[0];
    expect(card?.versions).toEqual([{ text: "first line / second part", createdAt: undefined }]);
    expect(card?.active).toBe(0);
  });

  test("text always follows the active version, whatever the file says", () => {
    const raw = { ...plain, cards: [{ scene: 1, text: "stale", active: 0, versions: [{ text: "one" }, { text: "two" }] }] };
    expect(parseManifest(raw).cards[0]?.text).toBe("one");
  });

  test("rejects a card with neither text nor versions, naming it", () => {
    expect(() => parseManifest({ ...plain, cards: [{ scene: 1 }] })).toThrow("cards[0]");
  });
});

describe("editing", () => {
  test("a new wording is appended, made active, and the old one kept", () => {
    const edited = addVersion(parseManifest(plain), 0, "  new line  ", AT);
    expect(edited.cards[0]?.text).toBe("new line");
    expect(edited.cards[0]?.versions.map((v) => v.text)).toEqual(["first line / second part", "new line"]);
    expect(edited.cards[0]?.active).toBe(1);
    expect(edited.cards[1]).toEqual(parseManifest(plain).cards[1]);
  });

  test("saving the same wording adds nothing; an empty one is refused", () => {
    const manifest = parseManifest(plain);
    expect(addVersion(manifest, 0, "first line / second part", AT).cards[0]?.versions).toHaveLength(1);
    expect(() => addVersion(manifest, 0, "   ", AT)).toThrow("empty");
  });

  test("an earlier version can be read again", () => {
    const back = setActiveVersion(addVersion(parseManifest(plain), 0, "new line", AT), 0, 0);
    expect(back.cards[0]?.text).toBe("first line / second part");
    expect(back.cards[0]?.versions).toHaveLength(2);
    expect(() => setActiveVersion(back, 0, 5)).toThrow("no version 5");
  });

  test("the written file parses back to the same manifest", () => {
    const edited = addVersion(parseManifest(plain), 1, "changed", AT);
    expect(parseManifest(JSON.parse(serializeManifest(edited)))).toEqual(edited);
  });
});

describe("serializeManifest", () => {
  test("only edited cards carry versions", () => {
    const written = JSON.parse(serializeManifest(addVersion(parseManifest(plain), 0, "new line", AT)));
    expect(written.cards[0].versions).toHaveLength(2);
    expect(written.cards[1]).toEqual({ scene: 1, text: "another" });
  });
});

describe("export", () => {
  const arabic = { slug: "ar", title: "سكريبت", cards: [{ scene: 1, label: "1.1", text: "جيف موديل جديد / من TypeSafe AI" }, { scene: 2, label: "2.1", text: "سطر تاني" }] };

  test("markdown has a heading per scene, the active wording, and keeps a right-to-left script right to left", () => {
    const md = scriptMarkdown(addVersion(parseManifest(arabic), 1, "سطر جديد", AT));
    expect(md).toContain('<div dir="rtl">');
    expect(md.startsWith("_2 cards")).toBe(true);
    expect(md).toContain("## Scene 1");
    expect(md).toContain("**1.1** جيف موديل جديد / من TypeSafe AI");
    expect(md).toContain("**2.1** سطر جديد");
    expect(md).not.toContain("سطر تاني");
  });

  test("earlier wordings only when asked", () => {
    const manifest = addVersion(parseManifest(arabic), 1, "سطر جديد", AT);
    expect(scriptMarkdown(manifest, { versions: true })).toContain("> v1: سطر تاني");
  });

  test("the print document is right to left and escapes the text", () => {
    const html = scriptPrintHtml(parseManifest({ ...arabic, cards: [{ scene: 1, text: "<b>سطر & تاني / تالت" }] }));
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("&lt;b&gt;سطر &amp; تاني");
    expect(html).toContain('<span class="pause"></span>');
  });
});
