import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Manifest } from "../src/manifest";

const DATA_TAG = '<script id="tp-data" type="application/json">{}</script>';

/** Both scripts/ and dist/ sit one folder below the package, whose build puts the whole page in dist/page.html. */
const PAGE = join(dirname(fileURLToPath(import.meta.url)), "..", "dist", "page.html");

/** The reading page as one HTML file: empty for the server, or read-only with `manifest` inside. */
export const pageHtml = (manifest?: Manifest): string => {
  const html = readFileSync(PAGE, "utf8");
  if (!html.includes(DATA_TAG)) throw new Error("the built page lost its data tag");
  if (!manifest) return html;
  const json = JSON.stringify(manifest).replaceAll("<", "\\u003c");
  return html.replace(DATA_TAG, () => `<script id="tp-data" type="application/json">${json}</script>`);
};
