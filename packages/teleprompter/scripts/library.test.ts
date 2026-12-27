import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scriptsText } from "../src/scripts";
import { library } from "./library";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "tp-lib-"));
});
afterEach(() => rmSync(root, { recursive: true }));

describe("script library", () => {
  test("creates a script, lists it, and refuses to overwrite it", async () => {
    const scripts = library(root);
    await scripts.create("intro", "Intro", ["First line", "Second / line"]);
    const [info] = await scripts.list();
    expect(info).toMatchObject({ slug: "intro", title: "Intro", cards: 2, open: 0 });
    expect(await scripts.slugOf()).toBe("intro");
    await expect(scripts.create("intro", "Again", ["x"])).rejects.toThrow("already exists");
  });

  test("folders without a manifest are not scripts, and a bad slug is refused", async () => {
    mkdirSync(join(root, "assets"));
    const scripts = library(root);
    await scripts.create("a-video", "A", ["x"]);
    expect((await scripts.list()).map((s) => s.slug)).toEqual(["a-video"]);
    expect(() => scripts.open("../escape")).toThrow("bad script name");
    await expect(scripts.create("bad/slug", "B", ["x"])).rejects.toThrow("bad script name");
  });

  test("several scripts need a name, and the error lists them", async () => {
    const scripts = library(root);
    await scripts.create("one", "One", ["x"]);
    await scripts.create("two", "Two", ["x"]);
    await expect(scripts.slugOf()).rejects.toThrow(/script is required: (one, two|two, one)/);
    expect(await scripts.slugOf("two")).toBe("two");
  });

  test("an unreadable manifest is listed as such, not hidden", async () => {
    mkdirSync(join(root, "broken"));
    writeFileSync(join(root, "broken", "teleprompter.json"), "{ nope");
    expect(scriptsText(await library(root).list())).toContain("broken | (unreadable teleprompter.json)");
  });
});
