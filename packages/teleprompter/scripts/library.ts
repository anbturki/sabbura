import { existsSync, statSync } from "node:fs";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseManifest, serializeManifest } from "../src/manifest";
import { isSlug, scriptInfo, type ScriptInfo } from "../src/scripts";
import { manifestFile, type ManifestFile } from "./manifest-file";
import { refuseLinks } from "./no-links";
import { pickSlug, type ScriptStore } from "./script-store";

export const MANIFEST_NAME = "teleprompter.json";

const isMissing = (cause: unknown) => cause instanceof Error && "code" in cause && cause.code === "ENOENT";

/** A folder of scripts, one `<slug>/teleprompter.json` each, so any number of videos share one place and one server. */
export const library = (root: string): Omit<ScriptStore, "open"> & { root: string; open: (slug: string) => ManifestFile } => {
  if (existsSync(root) && !statSync(root).isDirectory()) throw new Error(`${root} is a file, not a folder of scripts`);
  const files = new Map<string, ManifestFile>();
  const pathOf = (slug: string) => join(root, slug, MANIFEST_NAME);

  const open = (slug: string): ManifestFile => {
    if (!isSlug(slug)) throw new Error(`bad script name "${slug}"`);
    refuseLinks(join(root, slug), pathOf(slug));
    const known = files.get(slug);
    if (known) return known;
    const created = manifestFile(pathOf(slug));
    files.set(slug, created);
    return created;
  };

  const infoOf = async (slug: string): Promise<ScriptInfo | undefined> => {
    try {
      const [manifest, stats] = await Promise.all([open(slug).read(), stat(pathOf(slug))]);
      return scriptInfo(manifest, slug, stats.mtime);
    } catch (cause) {
      if (isMissing(cause)) return undefined;
      return { slug, title: "(unreadable teleprompter.json)", cards: 0, open: 0, suggested: 0, updatedAt: new Date(0).toISOString() };
    }
  };

  const list = async (): Promise<ScriptInfo[]> => {
    const entries = await readdir(root, { withFileTypes: true });
    const found = await Promise.all(entries.filter((entry) => entry.isDirectory() && isSlug(entry.name)).map((entry) => infoOf(entry.name)));
    return found.filter((info) => info !== undefined).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  };

  const slugOf = (slug?: string): Promise<string> => pickSlug(list, root, slug);

  const create = async (slug: string, title: string, lines: string[]): Promise<void> => {
    if (lines.length === 0) throw new Error("a script needs at least one line");
    const path = open(slug).file;
    if (existsSync(path)) throw new Error(`script ${slug} already exists`);
    await mkdir(dirname(path), { recursive: true });
    const manifest = parseManifest({ slug, title, cards: lines.map((text, i) => ({ scene: 1, label: String(i + 1), text })) });
    await writeFile(path, serializeManifest(manifest), { flag: "wx" });
  };

  return { kind: "disk", where: root, root, open, list, slugOf, create };
};

