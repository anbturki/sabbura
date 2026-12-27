import { useState } from "react";
import { scriptMarkdown, scriptPrintHtml, type ExportOptions, type Manifest } from "../src";

const download = (name: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};

/** Prints the script from a hidden frame, so the browser's print dialog (Save as PDF) gets the script, not the prompter. */
const printScript = (html: string) => {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;";
  frame.srcdoc = html;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    setTimeout(() => frame.remove(), 1000);
  };
  document.body.append(frame);
};

export const ExportMenu = ({ manifest }: { manifest: Manifest }) => {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState(false);
  const [notes, setNotes] = useState(true);
  const edited = manifest.cards.some((card) => card.versions.length > 1);
  const annotated = manifest.cards.some((card) => card.notes.length > 0);
  const options = (): ExportOptions => ({ versions, notes, date: new Date().toISOString().slice(0, 10) });
  const done = () => setOpen(false);

  return (
    <span className="export">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Export
      </button>
      {open && (
        <div className="export-menu" role="menu">
          {edited && (
            <label>
              <input type="checkbox" checked={versions} onChange={(event) => setVersions(event.target.checked)} /> include earlier wordings
            </label>
          )}
          {annotated && (
            <label>
              <input type="checkbox" checked={notes} onChange={(event) => setNotes(event.target.checked)} /> include open comments
            </label>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              download(`${manifest.slug}-script.md`, scriptMarkdown(manifest, options()), "text/markdown;charset=utf-8");
              done();
            }}
          >
            Markdown (.md)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              printScript(scriptPrintHtml(manifest, options()));
              done();
            }}
          >
            PDF (print, Save as PDF)
          </button>
        </div>
      )}
    </span>
  );
};
