# sabbura-teleprompter

One teleprompter for every video. A video ships a `teleprompter.json` manifest; this package reads it, shows one card per sentence, and saves line edits back into the same file as versions.

```bash
# edit and record: serves the page on http://127.0.0.1:3021, every edit is written to the manifest
npx sabbura-teleprompter serve videos/<slug>/teleprompter.json

# or serve the whole library (every <slug>/teleprompter.json in a folder): the page lists the scripts, ?script=<slug> opens one
npx sabbura-teleprompter serve videos

# a read-only single HTML file for a phone (default out: <manifest dir>/out/teleprompter.html)
npx sabbura-teleprompter page videos/<slug>/teleprompter.json [out.html]

# the script as Markdown and PDF (default: script.md + script.pdf next to the manifest; PDF through headless Chrome, CHROME_PATH to override)
npx sabbura-teleprompter export videos/<slug>/teleprompter.json [--md out.md] [--pdf out.pdf] [--versions] [--notes]
```

In a [Sabbura](https://sabbura.aliturki.com) project, `npx sabbura teleprompter` runs the same commands, and `npx sabbura teleprompter add` starts a manifest from a video's `src/narration.ts`.

## Library

A script is a folder `<slug>/teleprompter.json`; the library is any folder of them. The default is `videos/` in the folder you run it from; set `TELEPROMPTER_ROOT` or `--root <folder>` to use another place. `sabbura teleprompter add` and the MCP `teleprompter_create` both add a script to it. The slug is letters, digits, `-` and `_`.

## AI assistants (MCP)

One stdio MCP server for the whole library; each tool takes an optional `script` (the slug), which can be left out while the library has a single script.

Any assistant that speaks MCP can use it. For Claude Code:

```bash
claude mcp add teleprompter -- npx -y sabbura-teleprompter mcp --root <abs folder>
```

Claude Desktop: add the same command to `mcpServers` in `~/Library/Application Support/Claude/claude_desktop_config.json` (`"command": "npx", "args": ["-y", "sabbura-teleprompter", "mcp", "--root", "<abs folder>"]`), then quit and reopen it.

| Tool | Does |
|---|---|
| `teleprompter_scripts` | the scripts in the library: `slug \| title \| cards \| open comments \| suggested \| last edit`, newest first |
| `teleprompter_create` | a new script from `slug`, `title` and `lines` (one card each; `/` and `//` for pauses); fails if the slug exists |
| `teleprompter_comments` | comments with the line each is on (open by default). `script: "*"` searches every script; `query` matches the comment, its quoted words or its line; `context: "quote"` gives one short row per comment; `status`, `card`, and paging with `limit` (25) and `offset`; a footer says how to get the rest |
| `teleprompter_read` | lines as `#card [label] text`; `query` finds lines by text, `from` / `to` give a range, capped at 40 lines; a line on an earlier wording shows `(v2/3)`; `deleted: true` lists deleted cards; `suggestions: true` lists only lines with pending suggestions, each under its line |
| `teleprompter_edit` | a list of edits in one call, applied in order: `edit_line`, `use_version`, `add_card` (after a card, or at the end), `delete_card` (hides it; card numbers never shift), `restore_card`, `purge_card` (gone for good; the last live card cannot go), `comment` (by `quote`, or the whole line), `edit_comment`, `resolve`, `reopen`, `delete_comment`; to propose rather than change: `suggest` (a new wording for the line, or for `quote`d words), `suggest_card` (a new card after one), `withdraw_suggestion`, `accept_suggestion` (applies one like the Accept button; the tool description tells the assistant to use it only when you explicitly ask it to apply suggestions); any failure saves nothing |

To ask "list all comments": `teleprompter_comments` with `script: "*"` and `context: "quote"` is the cheapest; drop `context` to see each line too.

- Kept cheap on purpose: five tool definitions (about 5.3 KB), plain-text replies, each line's text sent once, open comments only by default, and a batch tool so several edits cost one call.
- Edits go through the same files the page uses, under a lock file (`teleprompter.json.lock`, removed after each write; a stale one is cleared after 10 seconds), so the page and the MCP server never write at once; with the page open, the page shows them within 2 seconds (it polls with an ETag, so an unchanged script costs a 304).
- Dependency: `@modelcontextprotocol/server` 2.3.1 and `zod` 4.6.7, pinned exactly.

## Kalam (optional)

[Kalam](https://github.com/anbturki/kalam) is a separate open source project for planning a series of videos and keeping their scripts. If you run it, the teleprompter can read and save the scripts it holds: start the MCP server with `--kalam <address of its API>` (or `TELEPROMPTER_KALAM_URL`), or use `sabbura-teleprompter/kalam` in code. Without it, scripts are files in a folder.

## The manifest

```json
{
  "slug": "intro-arabic",
  "title": "Intro",
  "phrases": true,
  "cards": [
    { "scene": 1, "label": "1.1", "text": "first sentence / its second part // a longer pause" },
    {
      "scene": 1, "label": "1.2", "text": "the wording to read now", "active": 1,
      "versions": [{ "text": "the first wording" }, { "text": "the wording to read now", "createdAt": "2026-10-16T13:23:18Z" }]
    }
  ]
}
```

- Write cards with `text` only; a card gets `versions` and `active` the first time a line is changed, and `text` always holds the active wording, so anything else that reads the file sees the line to say.
- `suggestions` on a card are changes an AI assistant proposed and nobody has accepted yet: `{ "id", "kind": "replace" | "insert", "text", "quote?", "from?", "to?", "reason?" }`. Accepting or rejecting removes the entry; the script only changes on accept.
- `deletedAt` on a card means it was deleted but can be restored: it keeps its place, so card numbers never shift, and it is left out of reading, exports and counts.
- `notes` on a card are comments: the highlighted words and what to remember about them, `{ "id", "from", "to", "quote", "note?", "resolvedAt?" }`, word positions counted without pause marks. `resolvedAt` is set once a comment is resolved. They follow their `quote` when the line is reworded; if the words are gone the comment is kept and listed as "line reworded".
- `/` is a short pause, `//` a long one. With `phrases: true` each card is read one pause-separated phrase at a time.
- `direction` (`rtl` / `ltr`) sets the reading direction of every line; left out, it comes from all the cards together, so an Arabic line full of English terms still reads right to left.
- A word in CAPS is a stress mark, except capitalised words the cards already use (`AI`, `JSON`), unless `acronyms` lists them.

## Reading

| Do | Key / click |
|---|---|
| next / previous part | Space, Down, PageDown, Enter / Up, PageUp, Backspace (pedals and clickers send these) |
| next / previous card | Right / Left |
| make a line the current one | click it (never moves on by itself) |
| jump to a card | click its segment in the progress bar, or the "Next" preview |
| change a line | double-click it, press `e`, or "Edit line"; Cmd/Ctrl+Enter saves it as a new version |
| comment | select words, then "Comment" (just those words); or right-click: with words selected it comments on the selection, with nothing selected on the whole line, or the whole phrase in phrase mode (the menu also has "Edit comment", "Resolve comment", "Delete comment" on a marked word, "Copy", "Edit line") |
| spot comments and suggestions | the card's progress segment changes colour (amber: open comments, violet: suggestions, half and half for both; the current one gets a white ring) with a matching dot above it (hover for the counts), and a colour bar sits beside the card, or beside each phrase in Phrases mode; the "Notes" toggle hides them |
| review a suggestion | An AI assistant proposes through the MCP; the page shows it under the line (a violet wavy underline marks the words it would replace) with Accept and Reject, and "Suggestions (n)" in the toolbar jumps to the next card that has one. Accept makes a new wording (or adds the card) and keeps the old wording as a version; nothing changes before that |
| copy for an AI assistant | right-click > "Copy card for an AI assistant" / "Copy phrase for an AI assistant" (or "Copy card" in the toolbar): script, card number, the phrase, the text and its open comments, ready to paste into a chat with the MCP connected |
| delete a card | right-click > "Delete card": hidden from reading and exports, restorable from "Deleted (n)" in the toolbar or with Undo; its number never shifts |
| delete a phrase | right-click a phrase (Phrases mode) > "Delete phrase": saved as a new wording, so the old one stays (Undo, or the version arrows) |
| open or change a comment | click a highlighted word or its listed comment (the dialog has Resolve / Reopen and Delete) |
| resolve or reopen | "Resolve" beside a listed comment; resolved comments lose their highlight and sit behind "Show resolved (n)", where "Reopen" brings them back |
| hide comments while reading | "Notes" in the toolbar |
| read an earlier wording | `‹ v2/3 ›` in the toolbar, or "Use this" in the editor |
| export the script | "Export": Markdown downloads a `.md`; PDF opens the print dialog with the whole script (Save as PDF). "include earlier wordings" appears once a line has versions; "include open comments" (checked by default) appears once a line has comments, and marks the words and lists the comments under their line; resolved comments are left out |

Text size, mirror, phrase mode and the current card are remembered per browser.

## Layout

| Path | What |
|---|---|
| `src/Teleprompter.tsx` | the reading surface; pure props, the host owns the toolbar and editing |
| `src/manifest.ts` | the manifest: parse, add a version, choose a version, write back |
| `src/source.ts` | where a page gets its manifest: `server` (editable) or `embedded` (a built page, read-only); adapters in `app/sources/` |
| `src/routes.ts` | the server's paths, shared by server and page |
| `src/ContextMenu.tsx` | the right-click menu |
| `src/agent.ts` | what the MCP tools do: read, list comments, apply edits (pure) |
| `src/notes.ts` | notes: anchoring to words, per-word marks |
| `src/export.ts` | the script as Markdown and as a print document (the PDF), shared by the page and `scripts/export.ts` |
| `app/` | the page: toolbar, line editor, version list |
| `src/scripts.ts` | what a library lists about a script (slug, title, cards, open comments) |
| `scripts/` | `serve.ts`, `build.ts`, `export.ts`, `mcp.ts`, `cli.ts` (the command), `library.ts` (the folder of scripts), `manifest-file.ts` (one file, locked) |
