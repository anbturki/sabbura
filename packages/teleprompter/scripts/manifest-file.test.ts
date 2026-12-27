import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addVersion } from "../src/manifest";
import { manifestFile } from "./manifest-file";

test("two writers on one file keep each other's edits", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tp-file-"));
  const file = join(dir, "teleprompter.json");
  writeFileSync(file, JSON.stringify({ slug: "t", title: "T", cards: Array.from({ length: 6 }, (_, i) => ({ scene: 1, text: `line ${i}` })) }));
  const page = manifestFile(file);
  const mcp = manifestFile(file);
  const edit = (writer: typeof page, card: number) => writer.change((manifest) => ({ manifest: addVersion(manifest, card, `edited ${card}`, "2026-10-17T00:00:00Z"), result: card }));
  await Promise.all([0, 2, 4].map((card) => edit(page, card)).concat([1, 3, 5].map((card) => edit(mcp, card))));
  const done = await page.read();
  expect(done.cards.map((card) => card.text)).toEqual([0, 1, 2, 3, 4, 5].map((i) => `edited ${i}`));
  rmSync(dir, { recursive: true });
});
