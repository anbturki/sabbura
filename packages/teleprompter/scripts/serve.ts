/**
 * Serves the teleprompter and writes every edit back into the manifest. Give it one teleprompter.json, or a folder of
 * <slug>/teleprompter.json to serve them all (the page lists them; ?script=<slug> opens one).
 * Usage: sabbura-teleprompter serve <teleprompter.json | folder> [--port 3021]
 */
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createHash } from "node:crypto";
import { existsSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { library } from "./library";
import { manifestFile, type ManifestFile } from "./manifest-file";
import { pageHtml } from "./page";
import { pageEdits } from "../src/edits";
import { parseManifest, type Manifest, type NewNote } from "../src/manifest";
import { ROUTES } from "../src/routes";
import { scriptInfo } from "../src/scripts";

const DEFAULT_PORT = "3021";
const HOST = "127.0.0.1";
const MAX_BODY_BYTES = 1024 * 1024;

const { positionals, values } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: { port: { type: "string", default: DEFAULT_PORT } },
});
const [manifestArg] = positionals;
if (!manifestArg) {
  process.stderr.write("usage: sabbura-teleprompter serve <teleprompter.json | folder> [--port 3021]\n");
  process.exit(1);
}
const port = Number(values.port);
const target = resolve(manifestArg);
if (!existsSync(target)) throw new Error(`there is nothing at ${target}`);
const scripts = statSync(target).isDirectory() ? library(target) : undefined;
const single = scripts ? undefined : manifestFile(target);

const localHosts = () => ["127.0.0.1", "localhost"].map((name) => `${name}:${port}`);

/** Another website open in the browser can send requests here, so only this server's own page may use it. */
const assertOwnPage = (request: Request) => {
  const origin = request.headers.get("origin");
  const hosts = localHosts();
  const knownOrigin = origin === null || hosts.some((host) => origin === `http://${host}`);
  if (!hosts.includes(request.headers.get("host") ?? "") || !knownOrigin) throw new Error("request from another site");
};

/** The script a request is for: the one file, or `?script=<slug>` in a folder (the only script there, when none is named). */
const storeFor = async (request: Request): Promise<ManifestFile> => {
  if (single) return single;
  const slug = new URL(request.url).searchParams.get("script") ?? undefined;
  return scripts ? scripts.open(await scripts.slugOf(slug)) : Promise.reject(new Error("no scripts"));
};

const change = async (request: Request, edit: (manifest: Manifest) => Manifest): Promise<Manifest> =>
  (await storeFor(request)).change((manifest) => {
    const updated = edit(manifest);
    return { manifest: updated, result: updated };
  });

/** The manifest with an ETag from the file's bytes, so the page can poll cheaply for edits made elsewhere (the MCP server). */
const manifestResponse = async (request: Request) => {
  const text = await readFile((await storeFor(request)).file, "utf8");
  const tag = `"${createHash("sha256").update(text).digest("base64url")}"`;
  if (request.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers: { ETag: tag } });
  return Response.json(parseManifest(JSON.parse(text)), { headers: { ETag: tag } });
};

const scriptsResponse = async (request: Request) => {
  if (scripts) return Response.json({ fixed: false, scripts: await scripts.list() });
  const manifest = await single?.read();
  const info = manifest && single ? scriptInfo(manifest, manifest.slug, new Date()) : undefined;
  return Response.json({ fixed: true, scripts: info ? [info] : [] });
};

const cardIndex = (raw: string | undefined) => {
  const index = Number(raw);
  if (!Number.isInteger(index) || index < 0) throw new Error(`bad card "${raw}"`);
  return index;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isString = (value: unknown): value is string => typeof value === "string";
const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
const isInteger = (value: unknown): value is number => Number.isInteger(value);

const bodyField = async <T>(request: Request, field: string, check: (value: unknown) => value is T): Promise<T> => {
  const body: unknown = await request.json();
  const value = isRecord(body) ? body[field] : undefined;
  if (!check(value)) throw new Error(`missing ${field}`);
  return value;
};
const newNote = async (request: Request): Promise<NewNote> => {
  const body: unknown = await request.json();
  if (!isRecord(body) || !isInteger(body.from) || !isInteger(body.to)) throw new Error("missing from and to");
  return { from: body.from, to: body.to, note: isString(body.note) ? body.note : undefined };
};

const replyWith = async (work: Promise<Manifest>) => Response.json(await work);

await (single ? single.read() : scripts?.list());
const page = pageHtml();

const app = new Hono();
app.onError((cause) => Response.json({ error: cause.message }, { status: 400 }));
app.use(async (c, next) => {
  assertOwnPage(c.req.raw);
  await next();
  c.header("Content-Security-Policy", "frame-ancestors 'none'");
  c.header("X-Content-Type-Options", "nosniff");
});
app.use(bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => c.json({ error: "that is too much text for one request" }, 413) }));
app.get("/", (c) => c.html(page));
app.get(ROUTES.scripts, (c) => scriptsResponse(c.req.raw));
app.get(ROUTES.manifest, (c) => manifestResponse(c.req.raw));
app.post(ROUTES.versions, async (c) => {
  const text = await bodyField(c.req.raw, "text", isString);
  return replyWith(change(c.req.raw, pageEdits.addVersion(cardIndex(c.req.param("card")), text)));
});
app.put(ROUTES.active, async (c) => {
  const version = await bodyField(c.req.raw, "version", isInteger);
  return replyWith(change(c.req.raw, pageEdits.setActive(cardIndex(c.req.param("card")), version)));
});
app.delete(ROUTES.card, (c) => replyWith(change(c.req.raw, pageEdits.purgeCard(cardIndex(c.req.param("card"))))));
app.delete(ROUTES.suggestion, (c) => replyWith(change(c.req.raw, pageEdits.rejectSuggestion(cardIndex(c.req.param("card")), c.req.param("suggestion")))));
app.post(ROUTES.accepted, (c) => replyWith(change(c.req.raw, pageEdits.acceptSuggestion(cardIndex(c.req.param("card")), c.req.param("suggestion")))));
app.put(ROUTES.deleted, async (c) => {
  const deleted = await bodyField(c.req.raw, "deleted", isBoolean);
  return replyWith(change(c.req.raw, pageEdits.setCardDeleted(cardIndex(c.req.param("card")), deleted)));
});
app.post(ROUTES.notes, async (c) => {
  const input = await newNote(c.req.raw);
  return replyWith(change(c.req.raw, pageEdits.addNote(cardIndex(c.req.param("card")), input)));
});
app.put(ROUTES.resolved, async (c) => {
  const resolved = await bodyField(c.req.raw, "resolved", isBoolean);
  return replyWith(change(c.req.raw, pageEdits.resolveNote(cardIndex(c.req.param("card")), c.req.param("note"), resolved)));
});
app.put(ROUTES.note, async (c) => {
  const text = await bodyField(c.req.raw, "note", isString);
  return replyWith(change(c.req.raw, pageEdits.updateNote(cardIndex(c.req.param("card")), c.req.param("note"), text)));
});
app.delete(ROUTES.note, (c) => replyWith(change(c.req.raw, pageEdits.removeNote(cardIndex(c.req.param("card")), c.req.param("note")))));

const server = serve({ fetch: app.fetch, hostname: HOST, port }, () => {
  process.stdout.write(`teleprompter for ${target}\n  http://${HOST}:${port}/\n`);
});
server.on("error", (cause: Error) => {
  process.stderr.write(`${cause.message}\nchoose another port with --port\n`);
  process.exit(1);
});
