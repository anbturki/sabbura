/**
 * Exports a manifest's script as Markdown and/or PDF (the print document through headless Chrome).
 * Usage: sabbura-teleprompter export <teleprompter.json> [--md out.md] [--pdf out.pdf] [--versions] [--notes]
 * With neither --md nor --pdf, writes both next to the manifest as script.md and script.pdf.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { scriptMarkdown, scriptPrintHtml } from "../src/export";
import { parseManifest } from "../src/manifest";
import { refuseLinks } from "./no-links";

const CHROME_PATHS = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"] as const;

const { positionals, values } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: { md: { type: "string" }, pdf: { type: "string" }, versions: { type: "boolean", default: false }, notes: { type: "boolean", default: false } },
});
const [manifestArg] = positionals;
if (!manifestArg) {
  process.stderr.write("usage: sabbura-teleprompter export <teleprompter.json> [--md out.md] [--pdf out.pdf] [--versions] [--notes]\n");
  process.exit(1);
}
const file = resolve(manifestArg);
const manifest = parseManifest(JSON.parse(readFileSync(file, "utf8")));
const options = { versions: values.versions, notes: values.notes, date: new Date().toISOString().slice(0, 10) };
const both = values.md === undefined && values.pdf === undefined;
const mdOut = values.md ?? (both ? join(dirname(file), "script.md") : undefined);
const pdfOut = values.pdf ?? (both ? join(dirname(file), "script.pdf") : undefined);

refuseLinks(...[mdOut, pdfOut].filter((path) => path !== undefined));

if (mdOut) {
  writeFileSync(resolve(mdOut), scriptMarkdown(manifest, options));
  process.stdout.write(`markdown -> ${resolve(mdOut)}\n`);
}

if (pdfOut) {
  const chrome = process.env.CHROME_PATH ?? CHROME_PATHS.find((path) => existsSync(path));
  if (!chrome) throw new Error("no Chrome found for the PDF; set CHROME_PATH");
  const tmp = mkdtempSync(join(tmpdir(), "teleprompter-print-"));
  const page = join(tmp, "script.html");
  writeFileSync(page, scriptPrintHtml(manifest, options));
  // Flags checked against Chrome 155: --print-to-pdf writes the file, --no-pdf-header-footer drops the URL and date lines.
  const print = spawnSync(chrome, ["--headless", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${resolve(pdfOut)}`, pathToFileURL(page).href], { stdio: "ignore" });
  rmSync(tmp, { recursive: true });
  if (print.status !== 0 || !existsSync(resolve(pdfOut))) throw new Error(`Chrome could not print the PDF (exit ${print.status})`);
  process.stdout.write(`pdf -> ${resolve(pdfOut)}\n`);
}
