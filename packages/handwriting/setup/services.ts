import { looksLikeAccountId, looksLikeKey } from "./secrets";
import { ELEVENLABS_REGIONS, type ElevenLabsRegion, type TranscriptionModel } from "../src/settings";

export type Checked<T> = { ok: true; value: T } | { ok: false; reason: string };

const TIMEOUT_MS = 30_000;
const CLOUDFLARE_API = "https://api.cloudflare.com/client/v4/accounts";
const [GLOBAL, US] = ELEVENLABS_REGIONS;

/** https://elevenlabs.io/docs/api-reference/voices/search lists the hosts. */
export const elevenLabsApi = (region: ElevenLabsRegion) => {
  if (region === GLOBAL) return "https://api.elevenlabs.io";
  if (region === US) return "https://api.us.elevenlabs.io";
  return `https://api.${region}.residency.elevenlabs.io`;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const records = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
/** Only the network's own code, such as ENOTFOUND: a message could repeat what was sent. */
const reasonOf = (cause: unknown) => {
  if (!(cause instanceof Error)) return "unknown problem";
  if (cause.name === "TimeoutError") return "no answer in time";
  return isRecord(cause.cause) && typeof cause.cause.code === "string" ? cause.cause.code : "no connection";
};

const NOT_SET = "no key is set. Run: sabbura setup";
const NOT_A_KEY = "has characters a key never has; copy it again";

export type Voice = { id: string; name: string; about: string };
export type VoiceModel = { id: string; name: string; languages: string[] };
export type Voices = { voices: Voice[]; models: VoiceModel[] };

const elevenLabsProblem = async (response: Response) => {
  const body: unknown = await response.json().catch(() => undefined);
  const detail = isRecord(body) && isRecord(body.detail) ? body.detail : {};
  if (detail.status === "missing_permissions") return `the key works, but it is not allowed to do this: ${String(detail.message)}. Turn the permission on for the key`;
  if (response.status === 401) return "ElevenLabs does not know this key";
  return `ElevenLabs answered HTTP ${response.status}${detail.message ? `: ${String(detail.message)}` : ""}`;
};

/** Lists the account's voices and speaking models: free, and it proves the key. */
export const checkElevenLabs = async (key: string, region: ElevenLabsRegion): Promise<Checked<Voices>> => {
  if (key === "") return { ok: false, reason: NOT_SET };
  if (!looksLikeKey(key)) return { ok: false, reason: `The ElevenLabs key ${NOT_A_KEY}` };
  const api = elevenLabsApi(region);
  const init = { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(TIMEOUT_MS) };
  try {
    const [voices, models] = await Promise.all([fetch(`${api}/v2/voices?page_size=100`, init), fetch(`${api}/v1/models`, init)]);
    const failed = [voices, models].find((response) => !response.ok);
    if (failed) return { ok: false, reason: await elevenLabsProblem(failed) };
    const listed: unknown = await voices.json();
    const found = records(isRecord(listed) ? listed.voices : []).map((voice) => ({
      id: String(voice.voice_id),
      name: String(voice.name ?? voice.voice_id),
      about: isRecord(voice.labels) ? Object.values(voice.labels).join(", ") : "",
    }));
    const speaking = records(await models.json())
      .filter((model) => model.can_do_text_to_speech === true)
      .map((model) => ({ id: String(model.model_id), name: String(model.name ?? model.model_id), languages: records(model.languages).map((language) => String(language.language_id)) }));
    return { ok: true, value: { voices: found, models: speaking } };
  } catch (cause) {
    return { ok: false, reason: `ElevenLabs could not be reached (${reasonOf(cause)})` };
  }
};

export type CloudflareAccess = { accountId: string; token: string };
type HeardWord = { word: string; start: number; end: number };
export type Transcript = { segments: { words?: HeardWord[] }[] | null; transcription_info: { duration: number } };

const cloudflareProblem = async (response: Response) => {
  const body: unknown = await response.json().catch(() => undefined);
  const first = records(isRecord(body) ? body.errors : [])[0];
  const said = first?.message ? ` (${String(first.message)})` : "";
  if (response.status === 401 || response.status === 403) return `Cloudflare refused this token for this account; it needs Workers AI Read and Edit${said}`;
  if (response.status === 404) return `Cloudflare has no such account${said}`;
  return `Cloudflare answered HTTP ${response.status}${said}`;
};

/** Whisper on Workers AI: https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/ */
export const transcribeAudio = async (access: CloudflareAccess, model: TranscriptionModel, audio: Uint8Array, language: string): Promise<Checked<Transcript>> => {
  if (access.accountId === "" || access.token === "") return { ok: false, reason: NOT_SET };
  if (!looksLikeAccountId(access.accountId)) return { ok: false, reason: "A Cloudflare account ID is 32 letters (a to f) and digits; copy it again" };
  if (!looksLikeKey(access.token)) return { ok: false, reason: `The Cloudflare token ${NOT_A_KEY}` };
  try {
    const response = await fetch(`${CLOUDFLARE_API}/${access.accountId}/ai/run/${model}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${access.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        audio: Buffer.from(audio).toString("base64"),
        language,
        condition_on_previous_text: false,
        hallucination_silence_threshold: 2,
      }),
    });
    if (!response.ok) return { ok: false, reason: await cloudflareProblem(response) };
    const body = (await response.json()) as { result: Transcript };
    return { ok: true, value: body.result };
  } catch (cause) {
    return { ok: false, reason: `Cloudflare could not be reached (${reasonOf(cause)})` };
  }
};
