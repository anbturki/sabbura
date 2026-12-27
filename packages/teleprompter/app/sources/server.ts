import { parseManifest, type Manifest, type ManifestSource, type ScriptInfo } from "../../src";
import { cardPath, notePath, ROUTES, suggestionPath } from "../../src/routes";

const manifestOf = async (response: Response, method: string, path: string): Promise<Manifest> => {
  const payload: unknown = await response.json().catch(() => undefined);
  if (payload === undefined) throw new Error(`The teleprompter server answered ${response.status} ${method} ${path} with no data; restart it to load the latest version.`);
  if (!response.ok) throw new Error(typeof payload === "object" && payload !== null && "error" in payload ? String(payload.error) : response.statusText);
  return parseManifest(payload);
};

const send = async (path: string, method: string, body?: unknown): Promise<Manifest> => {
  const response = await fetch(path, { method, headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  return manifestOf(response, method, path);
};

export type ScriptList = { fixed: boolean; scripts: ScriptInfo[] };

/** The scripts the server has: one fixed script, or every script in its folder. */
export const listScripts = async (): Promise<ScriptList> => {
  const response = await fetch(ROUTES.scripts);
  const payload = (await response.json().catch(() => undefined)) as ScriptList | { error: string } | undefined;
  if (!response.ok || !payload || "error" in payload) throw new Error(payload && "error" in payload ? payload.error : response.statusText);
  return payload;
};

/** The page served by `sabbura-teleprompter serve`: every edit is written to the manifest file. `script` names one script of a folder. */
export const serverSource = (script?: string): ManifestSource => {
  const at = (path: string) => (script === undefined ? path : `${path}?script=${encodeURIComponent(script)}`);
  let tag: string | undefined;
  const fetchManifest = async (): Promise<Manifest | undefined> => {
    const response = await fetch(at(ROUTES.manifest), { headers: tag === undefined ? {} : { "if-none-match": tag } });
    if (response.status === 304) return undefined;
    const manifest = await manifestOf(response, "GET", ROUTES.manifest);
    tag = response.headers.get("etag") ?? undefined;
    return manifest;
  };
  return {
    kind: "server",
    editable: true,
    load: async () => (await fetchManifest()) ?? Promise.reject(new Error("The teleprompter server sent no script.")),
    refresh: fetchManifest,
    addVersion: (card, text) => send(at(cardPath(ROUTES.versions, card)), "POST", { text }),
    setActive: (card, version) => send(at(cardPath(ROUTES.active, card)), "PUT", { version }),
    setCardDeleted: (card, deleted) => send(at(cardPath(ROUTES.deleted, card)), "PUT", { deleted }),
    purgeCard: (card) => send(at(cardPath(ROUTES.card, card)), "DELETE"),
    acceptSuggestion: (card, suggestion) => send(at(suggestionPath(ROUTES.accepted, card, suggestion)), "POST"),
    rejectSuggestion: (card, suggestion) => send(at(suggestionPath(ROUTES.suggestion, card, suggestion)), "DELETE"),
    addNote: (card, note) => send(at(cardPath(ROUTES.notes, card)), "POST", note),
    updateNote: (card, note, text) => send(at(notePath(ROUTES.note, card, note)), "PUT", { note: text }),
    resolveNote: (card, note, resolved) => send(at(notePath(ROUTES.resolved, card, note)), "PUT", { resolved }),
    removeNote: (card, note) => send(at(notePath(ROUTES.note, card, note)), "DELETE"),
  };
};
