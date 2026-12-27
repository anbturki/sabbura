import { randomUUID } from "node:crypto";
import { readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { refuseLinks } from "./no-links";
import { parseManifest, serializeManifest, type Manifest } from "../src/manifest";

const LOCK_RETRY_MS = 25;
const LOCK_TIMEOUT_MS = 5000;
const LOCK_STALE_MS = 10_000;

const alreadyExists = (cause: unknown) => cause instanceof Error && "code" in cause && cause.code === "EEXIST";

const isStale = async (lock: string) => {
  try {
    return Date.now() - (await stat(lock)).mtimeMs > LOCK_STALE_MS;
  } catch {
    return false;
  }
};

/** A lock file taken by creating it exclusively, so the page's server and the MCP server never write the same file at once. */
const withLock = async <T>(lock: string, work: () => Promise<T>): Promise<T> => {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  for (;;) {
    try {
      await writeFile(lock, String(process.pid), { flag: "wx" });
      break;
    } catch (cause) {
      if (!alreadyExists(cause)) throw cause;
      if (await isStale(lock)) await rm(lock, { force: true });
      else if (Date.now() > deadline) throw new Error(`the script is being written by another process (${lock})`);
      else await sleep(LOCK_RETRY_MS);
    }
  }
  try {
    return await work();
  } finally {
    await rm(lock, { force: true });
  }
};

/**
 * A manifest on disk with serialised edits: each change takes the file lock, re-reads the file, and writes by rename,
 * so an edit made elsewhere in the meantime (the page, an editor, the MCP server) is kept and a reader never sees half a file.
 */
export const manifestFile = (file: string) => {
  const read = async (): Promise<Manifest> => {
    refuseLinks(file);
    return parseManifest(JSON.parse(await readFile(file, "utf8")));
  };

  let queue: Promise<unknown> = Promise.resolve();
  const change = <T>(edit: (manifest: Manifest) => { manifest: Manifest; result: T }): Promise<T> => {
    const next = queue.then(() =>
      withLock(`${file}.lock`, async () => {
        const { manifest, result } = edit(await read());
        const temp = `${file}.${randomUUID()}.tmp`;
        await writeFile(temp, serializeManifest(manifest), { flag: "wx" });
        await rename(temp, file);
        return result;
      }),
    );
    queue = next.catch(() => undefined);
    return next;
  };

  return { file, read, change };
};

export type ManifestFile = ReturnType<typeof manifestFile>;
