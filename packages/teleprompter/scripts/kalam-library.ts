import { kalamApi, kalamScriptInfo } from "../src/kalam";
import { parseManifest, serializeManifest } from "../src/manifest";
import { pickSlug, type ScriptHandle, type ScriptStore } from "./script-store";

const MAX_TRIES = 3;

/** The scripts kept in kalam's database, through its API at `base`; a save that loses a race re-reads and replays the edit. */
export const kalamLibrary = (base: string): ScriptStore => {
  const api = kalamApi(base);

  const open = (slug: string): ScriptHandle => ({
    read: async () => parseManifest((await api.get(slug)).manifest),
    change: async (edit) => {
      for (let tries = 0; tries < MAX_TRIES; tries++) {
        const script = await api.get(slug);
        const { manifest, result } = edit(parseManifest(script.manifest));
        if (await api.save(slug, JSON.parse(serializeManifest(manifest)), script.revision)) return result;
      }
      throw new Error(`script ${slug} kept changing in kalam; try again`);
    },
  });

  const list = async () => (await api.list()).map(kalamScriptInfo);

  return {
    kind: "kalam",
    where: base,
    open,
    list,
    slugOf: (slug) => pickSlug(list, base, slug),
    create: async (slug, title, lines) => {
      if (lines.length === 0) throw new Error("a script needs at least one line");
      await api.create({ slug, title, lines });
    },
  };
};
