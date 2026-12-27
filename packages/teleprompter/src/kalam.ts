import type { ScriptInfo } from "./scripts";

/** A script as kalam's API lists it; `revision` goes back with every save so two writers cannot overwrite each other. */
export type KalamScript = {
  slug: string;
  title: string;
  episode_id: string | null;
  episode_title: string | null;
  revision: number;
  updated_at: string | null;
  cards: number;
  open: number;
  suggested: number;
};

export type KalamScriptDetail = KalamScript & { manifest: unknown };

export type NewKalamScript = { title: string; lines?: string[]; slug?: string; episode_id?: string };

const STALE = 409;
const SCRIPTS = "/teleprompter/scripts";

const failure = async (response: Response): Promise<Error> => {
  const payload: unknown = await response.json().catch(() => undefined);
  const detail = typeof payload === "object" && payload !== null && "detail" in payload ? String(payload.detail) : response.statusText;
  return new Error(detail);
};

/** kalam's teleprompter API at `base` (e.g. "/backend" in the kalam UI, "http://127.0.0.1:3551" from a script). */
export const kalamApi = (base: string) => {
  const at = (path: string) => `${base}${path}`;
  const call = async <T>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(at(path), { ...init, headers: { "content-type": "application/json", ...init?.headers } });
    if (!response.ok) throw await failure(response);
    return (await response.json()) as T;
  };
  const scriptPath = (slug: string) => `${SCRIPTS}/${encodeURIComponent(slug)}`;

  return {
    list: (episodeId?: string) => call<KalamScript[]>(episodeId === undefined ? SCRIPTS : `${SCRIPTS}?episode_id=${encodeURIComponent(episodeId)}`),
    get: (slug: string) => call<KalamScriptDetail>(scriptPath(slug)),
    create: (script: NewKalamScript) => call<KalamScriptDetail>(SCRIPTS, { method: "POST", body: JSON.stringify(script) }),
    link: (slug: string, episodeId: string | null) => call<KalamScriptDetail>(`${scriptPath(slug)}/episode`, { method: "PUT", body: JSON.stringify({ episode_id: episodeId }) }),
    remove: async (slug: string) => {
      const response = await fetch(at(scriptPath(slug)), { method: "DELETE" });
      if (!response.ok) throw await failure(response);
    },
    /** The saved script, or undefined when someone else saved first (the caller reloads and tries again). */
    save: async (slug: string, manifest: unknown, revision: number): Promise<KalamScriptDetail | undefined> => {
      const response = await fetch(at(scriptPath(slug)), { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ manifest, revision }) });
      if (response.status === STALE) return undefined;
      if (!response.ok) throw await failure(response);
      return (await response.json()) as KalamScriptDetail;
    },
  };
};

export type KalamApi = ReturnType<typeof kalamApi>;

export const kalamScriptInfo = (script: KalamScript): ScriptInfo => ({
  slug: script.slug,
  title: script.title,
  cards: script.cards,
  open: script.open,
  suggested: script.suggested,
  updatedAt: script.updated_at ?? new Date(0).toISOString(),
});
