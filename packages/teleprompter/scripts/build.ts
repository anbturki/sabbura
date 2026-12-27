/**
 * Makes one self-contained, read-only HTML teleprompter from a manifest, for a phone or a page with no server.
 * Usage: sabbura-teleprompter page <teleprompter.json> [out.html]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseManifest } from "../src/manifest";
import { refuseLinks } from "./no-links";
import { pageHtml } from "./page";

const [manifestArg, outArg] = process.argv.slice(2);
if (!manifestArg) {
  process.stderr.write("usage: sabbura-teleprompter page <teleprompter.json> [out.html]\n");
  process.exit(1);
}
const file = resolve(manifestArg);
const manifest = parseManifest(JSON.parse(readFileSync(file, "utf8")));
const out = resolve(outArg ?? join(dirname(file), "out", "teleprompter.html"));
refuseLinks(dirname(out), out);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, pageHtml(manifest));
process.stdout.write(`${manifest.cards.length} cards -> ${out}\n`);
