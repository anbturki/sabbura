/**
 * MCP server (stdio) for a library of teleprompter scripts (one <slug>/teleprompter.json each): an agent lists and
 * creates scripts, reads a script and its comments, edits lines, and answers comments. Few tools and terse text replies
 * keep the tokens low; the page picks edits up within seconds.
 * Usage: sabbura-teleprompter mcp [--root <folder>]   (default: TELEPROMPTER_ROOT, else ./videos of the working directory)
 *        sabbura-teleprompter mcp --kalam <api url>   (the scripts in kalam's database, e.g. http://127.0.0.1:3551)
 */
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import * as z from "zod/v4";
import {
  ACCEPT_SUGGESTION,
  ADD_CARD,
  applyOps,
  COMMENT,
  COMMENT_CONTEXTS,
  COMMENT_STATUSES,
  commentsText,
  DELETE_CARD,
  DELETE_COMMENT,
  EDIT_COMMENT,
  EDIT_LINE,
  findComments,
  OPEN,
  PURGE_CARD,
  readCards,
  REOPEN,
  RESOLVE,
  RESTORE_CARD,
  SUGGEST,
  SUGGEST_CARD,
  USE_VERSION,
  WITHDRAW_SUGGESTION,
  type CommentHit,
  type CommentQuery,
} from "../src/agent";
import { scriptsText } from "../src/scripts";
import { kalamLibrary } from "./kalam-library";
import { library } from "./library";
import type { ScriptStore } from "./script-store";

const DEFAULT_ROOT = resolve(process.cwd(), "videos");

const { values } = parseArgs({ args: process.argv.slice(2), options: { root: { type: "string" }, kalam: { type: "string" } } });
const kalam = values.kalam ?? process.env.TELEPROMPTER_KALAM_URL;
const scripts: ScriptStore = kalam ? kalamLibrary(kalam) : library(resolve(values.root ?? process.env.TELEPROMPTER_ROOT ?? DEFAULT_ROOT));
await scripts.list();

const text = (value: string) => ({ content: [{ type: "text" as const, text: value }] });

const index = z.number().int().min(0);
const script = z.string().optional().describe("script name; optional if the library has one");

const ALL_SCRIPTS = "*";

const open = async (name?: string) => scripts.open(await scripts.slugOf(name));

/** Comments of one script, or of every script in the library when the name is `*` (each hit then carries its script). */
const commentHits = async (name: string | undefined, query: CommentQuery): Promise<CommentHit[]> => {
  if (name !== ALL_SCRIPTS) return findComments(await (await open(name)).read(), query);
  const candidates = (await scripts.list()).filter((info) => info.open > 0 || query.status !== OPEN);
  const found = await Promise.all(candidates.map(async (info) => findComments(await scripts.open(info.slug).read(), query, info.slug)));
  return found.flat();
};

const ops = z.discriminatedUnion("op", [
  z.object({ op: z.literal(EDIT_LINE), card: index, text: z.string().describe("the full new wording; keep the / and // pause marks") }),
  z.object({
    op: z.literal(ADD_CARD),
    text: z.string(),
    after: index.optional().describe("insert after this card; omit to add at the end"),
    label: z.string().optional().describe("shown instead of Scene N, e.g. 3.4"),
  }),
  z.object({ op: z.enum([DELETE_CARD, RESTORE_CARD, PURGE_CARD]), card: index }),
  z.object({ op: z.literal(USE_VERSION), card: index, version: z.number().int().min(1).describe("1-based, as in v2/3") }),
  z.object({
    op: z.literal(COMMENT),
    card: index,
    text: z.string(),
    quote: z.string().optional().describe("words of the line to comment on; omit for the whole line"),
    occurrence: z.number().int().min(1).optional().describe("which repeat of the quote, 1-based"),
  }),
  z.object({ op: z.literal(EDIT_COMMENT), id: z.string(), text: z.string() }),
  z.object({ op: z.enum([RESOLVE, REOPEN, DELETE_COMMENT, WITHDRAW_SUGGESTION, ACCEPT_SUGGESTION]), id: z.string() }),
  z.object({
    op: z.literal(SUGGEST),
    card: index,
    text: z.string().describe("the proposed wording; keep the / and // pause marks"),
    quote: z.string().optional().describe("words of the line it would replace; omit to replace the whole line"),
    occurrence: z.number().int().min(1).optional(),
    reason: z.string().optional(),
  }),
  z.object({ op: z.literal(SUGGEST_CARD), card: index.describe("the new card goes after this one"), text: z.string(), reason: z.string().optional() }),
]);

const createServer = () => {
  const server = new McpServer({ name: "teleprompter", version: "1.0.0" });

  server.registerTool(
    "teleprompter_scripts",
    {
      description: "List the scripts (videos) in the library: slug | title | cards | open comments | suggested | last edit, newest first.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => text(scriptsText(await scripts.list())),
  );

  server.registerTool(
    "teleprompter_create",
    {
      description: "Create a new script (video) from its lines, one card per line; use / and // for short and long pauses. Fails if the slug exists.",
      inputSchema: z.object({ slug: z.string().describe("letters, digits, - and _"), title: z.string(), lines: z.array(z.string()).min(1) }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async ({ slug, title, lines }) => {
      await scripts.create(slug, title, lines);
      return text(`created ${slug} with ${lines.length} cards`);
    },
  );

  server.registerTool(
    "teleprompter_comments",
    {
      description: `List comments with the line they are on (open ones by default). script "${ALL_SCRIPTS}" searches every script. query matches comment, quoted words or line; context "quote" gives one short row per comment; paged by limit and offset.`,
      inputSchema: z.object({
        script,
        status: z.enum(COMMENT_STATUSES).optional().describe(`default ${OPEN}`),
        card: index.optional(),
        query: z.string().optional(),
        context: z.enum(COMMENT_CONTEXTS).optional().describe("default line"),
        limit: z.number().int().min(1).optional().describe("default 25"),
        offset: z.number().int().min(0).optional(),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ script: name, ...query }) => text(commentsText(await commentHits(name, query), query)),
  );

  server.registerTool(
    "teleprompter_read",
    {
      description: "Read lines as '#card [label] text'. / and // are short and long pauses. Use query to find lines by text, or from/to for a range; capped at 40 lines. deleted lists deleted cards; suggestions lists only lines with pending suggestions, each under its line.",
      inputSchema: z.object({ script, from: index.optional(), to: index.optional().describe("inclusive"), query: z.string().optional(), deleted: z.boolean().optional(), suggestions: z.boolean().optional(), limit: z.number().int().min(1).optional() }),
      annotations: { readOnlyHint: true },
    },
    async ({ script: name, ...query }) => text(readCards(await (await open(name)).read(), query)),
  );

  server.registerTool(
    "teleprompter_edit",
    {
      description:
        "Apply edits in order in one call: rewrite a line (new version), use_version, add_card, delete_card (hides it; numbers stay) / restore_card / purge_card (gone for good), comment on a line or quoted words, edit_comment, resolve, reopen, delete_comment by id. To propose a change instead of making it: suggest (new wording for the line or quoted words), suggest_card (a new card after one), withdraw_suggestion; a person accepts or rejects in the page. accept_suggestion applies one (just its words, or the new card) and only when the person explicitly asks you to apply suggestions; never accept on your own, and never copy a suggestion into a line yourself. Any failure saves nothing.",
      inputSchema: z.object({ script, ops: z.array(ops).min(1) }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false },
    },
    async ({ script: name, ops: edits }) => {
      const report = await (await open(name)).change((manifest) => {
        const done = applyOps(manifest, edits, () => crypto.randomUUID().slice(0, 8), new Date().toISOString());
        return { manifest: done.manifest, result: done.report };
      });
      return text(report.join("\n"));
    },
  );

  return server;
};

void serveStdio(createServer);
process.stderr.write(`teleprompter MCP for ${scripts.where}\n`);
