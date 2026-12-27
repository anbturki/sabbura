import { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN, ELEVENLABS_API_KEY } from "../../setup/secrets";
import { REMOTION_VERSION, TELEPROMPTER_PACKAGE } from "../../setup/packages";
import { checkElevenLabs, transcribeAudio, type Checked } from "../../setup/services";
import { silence } from "../../setup/wav";
import { CLOUDFLARE, ELEVENLABS } from "../../src/settings";
import { log } from "../output";
import { listVideos, packageDir, readJson, UserError, type Project } from "../project";

const report = <T>(service: string, result: Checked<T>) => {
  if (result.ok) log.success(`${service} accepts the key`);
  else log.error(`${service}: ${result.reason}`);
  return result.ok;
};

/** Checks the packages and every service the settings turn on. */
export const doctor = async (project: Project) => {
  const { root, settings, secrets } = project;
  const results: boolean[] = [];

  const remotion = packageDir(root, "remotion");
  const installed = remotion ? ((await readJson(`${remotion}/package.json`)) as { version: string }).version : undefined;
  if (installed === REMOTION_VERSION) log.success(`Remotion ${installed}`);
  else log.error(installed ? `Remotion is ${installed}, but this Sabbura needs ${REMOTION_VERSION}` : "The packages are not installed yet");
  results.push(installed === REMOTION_VERSION);
  log.info(`${listVideos(project).length} video(s) in ${settings.videosDir}/`);

  if (settings.narration.source === ELEVENLABS) {
    results.push(report("ElevenLabs", await checkElevenLabs(secrets[ELEVENLABS_API_KEY]?.value ?? "", settings.narration.region)));
  }
  if (settings.transcription.provider === CLOUDFLARE) {
    const access = { accountId: secrets[CLOUDFLARE_ACCOUNT_ID]?.value ?? "", token: secrets[CLOUDFLARE_API_TOKEN]?.value ?? "" };
    results.push(report("Cloudflare", await transcribeAudio(access, settings.transcription.model, silence(0.5), settings.language)));
  }
  if (settings.teleprompter.enabled) {
    const found = packageDir(root, TELEPROMPTER_PACKAGE) !== undefined;
    if (found) log.success("The teleprompter is installed");
    else log.error("The teleprompter is on in the settings but not installed");
    results.push(found);
  }
  if (results.includes(false)) throw new UserError("Something needs attention: see above");
};
