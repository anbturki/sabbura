import { existsSync, readFileSync } from "node:fs";
import { chmod, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { refuseLinks } from "./no-links";
import { FROM_ENVIRONMENT, FROM_FILE, looksLikeKey, SECRET_NAMES, TYPED, type Secret, type SecretName, type Secrets } from "./secrets";

/** Not .env: Remotion puts everything in .env and .env.local on the pages it opens. */
export const KEYS_FILE = ".env.sabbura";
const GITIGNORE = ".gitignore";
const OWNER_ONLY = 0o600;

const textOf = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");

/** Known keys, with the environment's own values first. */
export const readSecrets = (root: string | undefined): Secrets => {
  const saved = root === undefined ? {} : parseEnv(textOf(join(root, KEYS_FILE)));
  const find = (name: SecretName): Secret | undefined => {
    const given = process.env[name];
    if (given) return { value: given, source: FROM_ENVIRONMENT };
    const value = saved[name];
    return value ? { value, source: FROM_FILE } : undefined;
  };
  return Object.fromEntries(SECRET_NAMES.map((name) => [name, find(name)]));
};

const ignores = (line: string) => [KEYS_FILE, `/${KEYS_FILE}`, ".env*", ".env.*"].includes(line.trim());

const ignoreKeysFile = async (root: string) => {
  const path = join(root, GITIGNORE);
  const text = existsSync(path) ? await readFile(path, "utf8") : "";
  if (text.split("\n").some(ignores)) return;
  const gap = text === "" || text.endsWith("\n") ? "" : "\n";
  await writeFile(path, `${text}${gap}${KEYS_FILE}\n`);
};

/** Throws before anything is written when a key could not be saved safely. */
export const checkKeysFile = (root: string) => {
  for (const name of [KEYS_FILE, GITIGNORE]) refuseLinks(root, join(root, name));
};

/** Writes only the keys the person typed; every other line of the file stays as it is. */
export const saveSecrets = async (root: string, secrets: Secrets) => {
  const typed = SECRET_NAMES.flatMap((name) => {
    const secret = secrets[name];
    return secret?.source === TYPED ? [{ name, value: secret.value }] : [];
  });
  if (typed.length === 0) return;
  checkKeysFile(root);
  const path = join(root, KEYS_FILE);
  let text = textOf(path);
  for (const { name, value } of typed) {
    if (!looksLikeKey(value)) throw new Error(`${name} has characters a key never has; copy it again`);
    const line = new RegExp(`^\\s*(export\\s+)?${name}\\s*=.*$`, "m");
    if (line.test(text)) {
      text = text.replace(line, () => `${name}=${value}`);
      continue;
    }
    const gap = text === "" || text.endsWith("\n") ? "" : "\n";
    text = `${text}${gap}${name}=${value}\n`;
  }
  await ignoreKeysFile(root);
  await writeFile(path, text, { mode: OWNER_ONLY });
  await chmod(path, OWNER_ONLY);
};

/** What the person should know about keys that come from the environment, or nothing. */
export const environmentNote = (secrets: Secrets): string | undefined => {
  const used = SECRET_NAMES.filter((name) => secrets[name]?.source === FROM_ENVIRONMENT);
  const hidden = SECRET_NAMES.filter((name) => secrets[name]?.source === TYPED && process.env[name]);
  if (used.length > 0) return `${used.join(" and ")} came from your environment and was not saved. Keep it set there, or run sabbura setup without it to type it`;
  if (hidden.length > 0) return `${hidden.join(" and ")} is also set in your environment, and that value is used first`;
  return undefined;
};
