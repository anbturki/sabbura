import type { Manifest } from "../src/manifest";
import type { ScriptInfo } from "../src/scripts";

/** Where a library of scripts lives: a folder of teleprompter.json files, or kalam's database through its API. */
export const STORE_KINDS = ["disk", "kalam"] as const;
export type StoreKind = (typeof STORE_KINDS)[number];

export type ScriptHandle = {
  read: () => Promise<Manifest>;
  /** Re-reads the script, applies the edit and saves it, so a change made elsewhere in the meantime is kept. */
  change: <T>(edit: (manifest: Manifest) => { manifest: Manifest; result: T }) => Promise<T>;
};

export type ScriptStore = {
  kind: StoreKind;
  /** The folder or the API address, for messages. */
  where: string;
  open: (slug: string) => ScriptHandle;
  list: () => Promise<ScriptInfo[]>;
  slugOf: (slug?: string) => Promise<string>;
  create: (slug: string, title: string, lines: string[]) => Promise<void>;
};

const LISTED_ON_ERROR = 20;

/** The named script, or the only one there is; with several and no name, the error lists them. */
export const pickSlug = async (list: () => Promise<ScriptInfo[]>, where: string, slug?: string): Promise<string> => {
  if (slug) return slug;
  const all = await list();
  const [only] = all;
  if (only && all.length === 1) return only.slug;
  if (all.length === 0) throw new Error(`no scripts in ${where}`);
  throw new Error(`script is required: ${all.slice(0, LISTED_ON_ERROR).map((s) => s.slug).join(", ")}`);
};
