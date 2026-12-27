import * as p from "@clack/prompts";
import { checkConfigFile, configText, saveConfig } from "../../setup/config-file";
import { checkKeysFile, environmentNote, KEYS_FILE, saveSecrets } from "../../setup/keys-file";
import type { Flags } from "../../setup/flags";
import { TELEPROMPTER_PACKAGE, TELEPROMPTER_VERSION } from "../../setup/packages";
import { askSettings } from "../../setup/questions";
import { packageDir, type Project } from "../project";

export const setup = async (project: Project, flags: Flags, interactive: boolean) => {
  const { root, settings: current, secrets: saved } = project;
  checkConfigFile(root);
  checkKeysFile(root);
  if (interactive) p.intro("Sabbura settings. Press Enter to keep a value, Ctrl+C to stop without changing anything");
  const { settings, secrets } = await askSettings({ current, saved, flags, interactive });
  const text = await configText(root, settings);
  await saveConfig(root, text);
  await saveSecrets(root, secrets);
  const lines = [`Saved in sabbura.config.ts. Keys you type are in ${KEYS_FILE}, which only you can read.`];
  const note = environmentNote(secrets);
  if (note) lines.push(note);
  if (settings.videosDir !== current.videosDir) lines.push(`New videos go to ${settings.videosDir}/. Move the ones in ${current.videosDir}/ there yourself, and fix the settings import in their src files.`);
  if (settings.teleprompter.enabled && !packageDir(root, TELEPROMPTER_PACKAGE)) lines.push(`Add the teleprompter with: npm install ${TELEPROMPTER_PACKAGE}@${TELEPROMPTER_VERSION}, then make a script for a video with: sabbura teleprompter add`);
  p.outro(lines.join("\n   "));
};
