import { directionOf, liveCards, type Manifest, type ManifestCard } from "./manifest";
import { anchorNotes, isOpen, wordMarks } from "./notes";
import { PAUSE_RE, RTL, SEGMENT_KINDS, segments } from "./text";

const [, PAUSE] = SEGMENT_KINDS;

/** What an export is made as. `pdf` is the print document, saved as PDF by the browser or by headless Chrome. */
export const EXPORT_FORMATS = ["markdown", "pdf"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export const [MARKDOWN, PDF] = EXPORT_FORMATS;

export type ExportOptions = {
  /** Also list every earlier wording of a changed line. */
  versions?: boolean;
  /** Mark highlighted words and list the comments under their line. */
  notes?: boolean;
  /** When the export was made, shown under the title. */
  date?: string;
};

const scenesOf = (cards: ManifestCard[]): { scene: number; cards: ManifestCard[] }[] =>
  cards.reduce<{ scene: number; cards: ManifestCard[] }[]>((groups, card) => {
    const last = groups[groups.length - 1];
    if (last && last.scene === card.scene) last.cards.push(card);
    else groups.push({ scene: card.scene, cards: [card] });
    return groups;
  }, []);

const earlier = (card: ManifestCard) => card.versions.map((version, i) => ({ ...version, number: i + 1 })).filter((_, i) => i !== card.active);

type NoteLine = { quote: string; comment?: string; detached: boolean };

const NO_WORDS: ReadonlySet<number> = new Set();

const markedWords = (card: ManifestCard): ReadonlySet<number> => new Set(wordMarks(anchorNotes(card.text, card.notes).anchored).keys());

/** Open comments, plus any whose words the line no longer has, so nothing still to do is dropped from an export. */
const noteLines = (card: ManifestCard): NoteLine[] => {
  const { anchored, detached } = anchorNotes(card.text, card.notes);
  const here = anchored.filter(({ note }) => isOpen(note)).map(({ note }) => ({ quote: note.quote, comment: note.note, detached: false }));
  return [...here, ...detached.filter(isOpen).map((note) => ({ quote: note.quote, comment: note.note, detached: true }))];
};

/** Markdown shows raw HTML, so a line of the script must not become a tag. */
const escapeMarkdown = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

const oneLine = (text: string) => text.replace(/\s+/g, " ");

const noteParts = ({ quote, comment, detached }: NoteLine) => ({
  label: "Comment",
  quote,
  status: detached ? " (line since reworded)" : "",
  comment: comment === undefined ? "" : `: ${oneLine(comment)}`,
});

const noteMarkdown = (line: NoteLine) => {
  const { label, quote, status, comment } = noteParts(line);
  return `- ${label} on "${escapeMarkdown(quote)}"${status}${escapeMarkdown(comment)}`;
};

/** The card's own text with each highlighted word in `<mark>`, pause marks and spacing untouched. */
const markdownText = (text: string, marked: ReadonlySet<number>) => {
  let index = 0;
  return text
    .split(PAUSE_RE)
    .map((part) => (PAUSE_RE.test(part) ? part : part.replace(/\S+/g, (word) => (marked.has(index++) ? `<mark>${escapeMarkdown(word)}</mark>` : escapeMarkdown(word)))))
    .join("");
};

const subtitle = (manifest: Manifest, options: ExportOptions) =>
  [`${liveCards(manifest).length} cards`, options.date].filter((part) => part !== undefined).join(" · ");

const cardMarkdown = (card: ManifestCard, options: ExportOptions): string[] => {
  const text = options.notes ? markdownText(card.text, markedWords(card)) : escapeMarkdown(card.text);
  const notes = options.notes ? noteLines(card).map(noteMarkdown) : [];
  const history = options.versions ? earlier(card).map((v) => `> v${v.number}: ${escapeMarkdown(v.text)}`) : [];
  const extras = [...notes, ...history];
  const head = `**${escapeMarkdown(card.label ?? "")}** ${text}`.trim();
  return extras.length === 0 ? [head, ""] : [head, "", ...extras, ""];
};

/** The script as Markdown: a heading per scene, one paragraph per card, pause marks kept as `/` and `//`. */
export const scriptMarkdown = (manifest: Manifest, options: ExportOptions = {}): string => {
  const body = scenesOf(liveCards(manifest)).flatMap(({ scene, cards }) => [
    `## Scene ${scene}`,
    "",
    ...cards.flatMap((card) => cardMarkdown(card, options)),
  ]);
  const meta = `_${subtitle(manifest, options)}_\n\n`;
  const page = [`# ${escapeMarkdown(manifest.title)}`, "", ...body].join("\n").trimEnd();
  // GitHub and most viewers honour dir on an HTML block; the blank lines keep the Markdown inside it rendered.
  // The English subtitle stays outside it, where its number keeps its place.
  return directionOf(manifest) === RTL ? `${meta}<div dir="rtl">\n\n${page}\n\n</div>\n` : `${meta}${page}\n`;
};

const escapeHtml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** Pause marks as small bars, parsed exactly as the prompter parses them, so the printed script reads the same. */
const withPauses = (text: string, marked: ReadonlySet<number> = NO_WORDS) => {
  let index = 0;
  const wordHtml = (word: string) => (marked.has(index++) ? `<mark>${escapeHtml(word)}</mark>` : escapeHtml(word));
  return segments(text)
    .map((segment) => (segment.kind === PAUSE ? `<span class="${segment.long ? "pause long" : "pause"}"></span>` : segment.words.map((word) => wordHtml(word.text)).join(" ")))
    .join(" ");
};

const noteHtml = (line: NoteLine) => {
  const { label, quote, status, comment } = noteParts(line);
  return `<li><b>${label}</b> on "${escapeHtml(quote)}"${status}${escapeHtml(comment)}</li>`;
};

const PRINT_CSS = `
@page { size: A4; margin: 18mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 15px/1.75 "Atkinson Hyperlegible", "Geeza Pro", "Noto Naskh Arabic", system-ui, sans-serif; }
h1 { margin: 0 0 4px; font-size: 26px; }
.meta { margin: 0 0 24px; color: #666; font-size: 12px; }
h2 { margin: 28px 0 10px; padding-bottom: 4px; border-bottom: 1px solid #ddd; font-size: 15px; color: #444; break-after: avoid; }
.card { display: flex; gap: 12px; margin: 0 0 12px; break-inside: avoid; }
.label { flex: none; min-width: 32px; color: #0f766e; font: 600 12px/2.2 ui-monospace, Menlo, monospace; }
.text { margin: 0; }
.pause { display: inline-block; width: 3px; height: 0.8em; margin-inline: 4px; border-radius: 1px; background: #14b8a6; vertical-align: -0.05em; }
.pause.long { width: 8px; background: linear-gradient(90deg, #14b8a6 0 35%, transparent 35% 65%, #14b8a6 65%); }
mark { background: #fde68a; color: inherit; border-radius: 2px; }
.notes { margin: 4px 0 0; padding-inline-start: 18px; color: #92400e; font-size: 13px; }
.earlier { margin: 4px 0 0; padding: 0; list-style: none; color: #777; font-size: 13px; }
`;

/** The script as a printable HTML document; printing it (browser or headless Chrome) is the PDF export. */
export const scriptPrintHtml = (manifest: Manifest, options: ExportOptions = {}): string => {
  const dir = directionOf(manifest);
  const scenes = scenesOf(liveCards(manifest))
    .map(({ scene, cards }) => {
      const items = cards
        .map((card) => {
          const history = options.versions ? earlier(card).map((v) => `<li>v${v.number}: ${withPauses(v.text)}</li>`).join("") : "";
          const notes = options.notes ? noteLines(card).map(noteHtml).join("") : "";
          const text = withPauses(card.text, options.notes ? markedWords(card) : NO_WORDS);
          return `<div class="card"><span class="label">${escapeHtml(card.label ?? "")}</span><div><p class="text">${text}</p>${notes ? `<ul class="notes">${notes}</ul>` : ""}${history ? `<ul class="earlier">${history}</ul>` : ""}</div></div>`;
        })
        .join("\n");
      return `<h2>Scene ${scene}</h2>\n${items}`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="${dir === RTL ? "ar" : "en"}" dir="${dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(manifest.title)} - Script</title>
<style>${PRINT_CSS}</style>
</head>
<body>
<h1>${escapeHtml(manifest.title)}</h1>
<p class="meta"><bdi>${escapeHtml(subtitle(manifest, options))}</bdi></p>
${scenes}
</body>
</html>
`;
};
