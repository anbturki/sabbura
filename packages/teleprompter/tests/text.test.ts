import { describe, expect, test } from "bun:test";
import { phrases, scriptDirection, segments, textDirection } from "../src";

describe("segments", () => {
  test("splits words and short/long pauses, marks CAPS stress but not script acronyms", () => {
    expect(segments("Imagine an AI / for GLOBAL supply // chains.", ["AI"])).toEqual([
      { kind: "words", words: [{ text: "Imagine", stress: false }, { text: "an", stress: false }, { text: "AI", stress: false }] },
      { kind: "pause", long: false },
      { kind: "words", words: [{ text: "for", stress: false }, { text: "GLOBAL", stress: true }, { text: "supply", stress: false }] },
      { kind: "pause", long: true },
      { kind: "words", words: [{ text: "chains.", stress: false }] },
    ]);
  });

  test("single capitals are not stress", () => {
    expect(segments("I think A is fine.")).toEqual([{ kind: "words", words: ["I", "think", "A", "is", "fine."].map((text) => ({ text, stress: false })) }]);
  });
});

describe("phrases", () => {
  test("splits at short and long pauses and drops empty parts", () => {
    expect(phrases("جيف هو موديل جديد / من ستارت أب // اسمها TypeSafe AI، /")).toEqual(["جيف هو موديل جديد", "من ستارت أب", "اسمها TypeSafe AI،"]);
  });

  test("a card without marks is one phrase", () => {
    expect(phrases("No marks here.")).toEqual(["No marks here."]);
  });
});

describe("textDirection", () => {
  test("follows the script most letters are in", () => {
    expect(textDirection("TypeSafe بتقول إن جيف نوع جديد")).toBe("rtl");
    expect(textDirection("Imagine an AI for supply chains.")).toBe("ltr");
    expect(textDirection("«٤٩ دولار» كل عملية")).toBe("rtl");
    expect(textDirection("")).toBe("ltr");
  });
});

describe("scriptDirection", () => {
  test("an Arabic script keeps right to left on a line heavy with English terms", () => {
    const line = "أو الـ reasoning models،زي o1 من OpenAI أو DeepSeek R1 مثلاً،";
    expect(textDirection(line)).toBe("ltr");
    expect(scriptDirection(["ولو بصينا على ال Models اللي بتفكر قبل ما ترد،", line, "هنلاقيها خدت الموضوع خطوة أبعد"])).toBe("rtl");
  });
});
