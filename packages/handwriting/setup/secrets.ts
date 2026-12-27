/** The names Sabbura reads from the project's keys file or from the environment. */
export const SECRET_NAMES = ["ELEVENLABS_API_KEY", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"] as const;
export type SecretName = (typeof SECRET_NAMES)[number];
export const [ELEVENLABS_API_KEY, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN] = SECRET_NAMES;

/** Where a key came from. Only a typed one is written to the keys file. */
export const SECRET_SOURCES = ["environment", "file", "typed"] as const;
export type SecretSource = (typeof SECRET_SOURCES)[number];
export const [FROM_ENVIRONMENT, FROM_FILE, TYPED] = SECRET_SOURCES;

export type Secret = { value: string; source: SecretSource };
export type Secrets = Partial<Record<SecretName, Secret>>;

const KEY_CHARACTERS = /^[\w./:@%+=-]+$/;
/** Asked before a key is sent or saved: a refusal further on could print the key. */
export const looksLikeKey = (value: string) => KEY_CHARACTERS.test(value);

const ACCOUNT_ID = /^[0-9a-f]{32}$/;
export const looksLikeAccountId = (value: string) => ACCOUNT_ID.test(value);
