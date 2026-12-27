#!/usr/bin/env node
import * as p from "@clack/prompts";
import { parseArgs, type ParseArgsConfig } from "node:util";
import { CONFIG_FILE } from "../setup/config-file";
import { parseFlags, SETUP_HELP, SETUP_OPTIONS } from "../setup/flags";
import { ENGINE_VERSION } from "../setup/packages";
import { Cancelled } from "../setup/questions";
import { check } from "./commands/check";
import { clavid } from "./commands/clavid";
import { BROWSER_NOTE, dev, render } from "./commands/dev";
import { doctor } from "./commands/doctor";
import { estimate } from "./commands/estimate";
import { newVideo } from "./commands/new";
import { overlaps } from "./commands/overlaps";
import { presenterProxy } from "./commands/presenter-proxy";
import { recording } from "./commands/recording";
import { retime } from "./commands/retime";
import { setup } from "./commands/setup";
import { sheet } from "./commands/sheet";
import { teleprompter, TELEPROMPTER_ACTIONS } from "./commands/teleprompter";
import { voice } from "./commands/voice";
import { log, print } from "./output";
import { openProject, openVideo, UserError } from "./project";
import { shapeVideo } from "./shape";

const HELP = `sabbura ${ENGINE_VERSION}

Make a video
  sabbura new <folder> ["Title"]         a new video with a sample board
  sabbura dev [video]                    see it in the browser while you change it
  sabbura render [video]                 make the mp4 (--out file, --composition id)
  sabbura sheet [video]                  one picture with stills (--count 6, --composition id)

Narration
  sabbura voice [video]                  read src/narration.ts aloud with ElevenLabs (--dry: only count)
  sabbura recording <file> [video]       add your own voice or camera recording
  sabbura transcribe <file> [video]      the same, and find when each word is said (--language ar, --full 0,1, --hold 2)
  sabbura estimate [video]               guess the word times from src/narration.ts (--rate 2.4)
  sabbura check [video]                  when each drawing starts against its word (--export SYNCED)

Teleprompter
  sabbura teleprompter [${TELEPROMPTER_ACTIONS.join("|")}] [video]

More
  sabbura setup                          change the settings and keys (setup --help: flags for scripts)
  sabbura doctor                         check the packages and keys
  sabbura shape [video]                  prepare Arabic text (dev, render, sheet and check do it for you)
  sabbura overlaps [video]               drawings that collide (--export SYNCED, --stage x,y,w,h)
  sabbura retime <timeline> <old-edits> <new-edits> [video]   keep word times after a new cut (--hold 3)
  sabbura clavid [video]                 a timeline for the Clavid video editor, https://clavid.aliturki.com (--presenter asset --voice asset)
  sabbura presenter-proxy [video]        the recording copies that timeline needs

[video] can be left out while there is only one. Anything after -- goes to Remotion.
${BROWSER_NOTE}`;

type Options = NonNullable<ParseArgsConfig["options"]>;

const [name = "help", ...rest] = process.argv.slice(2);
const split = rest.indexOf("--");
const args = split === -1 ? rest : rest.slice(0, split);
const extra = split === -1 ? [] : rest.slice(split + 1);

const parse = <T extends Options>(options: T) => parseArgs({ args, options, allowPositionals: true, allowNegative: true });

const numberOf = (flag: string, value: string, min: number, max: number) => {
  const number = Number(value);
  if (value.trim() === "" || !(number >= min && number <= max)) throw new UserError(`--${flag} must be a number from ${min} to ${max} (not "${value}")`);
  return number;
};

const need = (value: string | undefined, usage: string): string => {
  if (value === undefined) throw new UserError(`Usage: sabbura ${usage}`);
  return value;
};

const EXPORT = { export: { type: "string", default: "SYNCED" } } as const;

const record = async (words: boolean) => {
  const { positionals, values } = parse({ language: { type: "string" }, full: { type: "string", default: "" }, hold: { type: "string", default: "2" } });
  const [file, slug] = positionals;
  const path = need(file, `${name} <file> [video]`);
  const project = await openProject();
  const full = values.full.split(",").filter((part) => part !== "").map((part) => numberOf("full", part, 0, 100_000));
  await recording(project, openVideo(project, slug), path, { words, language: values.language, full, hold: numberOf("hold", values.hold, 0, 600) });
};

const commands: Record<string, () => Promise<unknown>> = {
  help: async () => print(HELP),
  version: async () => print(ENGINE_VERSION),
  new: async () => {
    const [slug, title] = parse({}).positionals;
    await newVideo(await openProject(), need(slug, 'new <folder> ["Title"]'), title);
  },
  dev: async () => {
    const [slug] = parse({}).positionals;
    const project = await openProject();
    await dev(project, openVideo(project, slug), extra);
  },
  render: async () => {
    const { positionals, values } = parse({ out: { type: "string" }, composition: { type: "string" } });
    const project = await openProject();
    await render(project, openVideo(project, positionals[0]), values, extra);
  },
  sheet: async () => {
    const { positionals, values } = parse({ count: { type: "string", default: "6" }, composition: { type: "string" } });
    const project = await openProject();
    const count = Math.round(numberOf("count", values.count, 1, 100));
    await sheet(project, openVideo(project, positionals[0]), { composition: values.composition, count });
  },
  voice: async () => {
    const { positionals, values } = parse({ dry: { type: "boolean", default: false } });
    const project = await openProject();
    await voice(project, openVideo(project, positionals[0]), values.dry);
  },
  recording: () => record(false),
  transcribe: () => record(true),
  estimate: async () => {
    const { positionals, values } = parse({ rate: { type: "string", default: "2.4" } });
    const project = await openProject();
    await estimate(project, openVideo(project, positionals[0]), numberOf("rate", values.rate, 0.1, 20));
  },
  check: async () => {
    const { positionals, values } = parse(EXPORT);
    const project = await openProject();
    await check(project, openVideo(project, positionals[0]), values.export);
  },
  shape: async () => {
    const [slug] = parse({}).positionals;
    const project = await openProject();
    const count = await shapeVideo(project, openVideo(project, slug));
    log.success(`${count} Arabic text(s) are ready to draw`);
  },
  overlaps: async () => {
    const { positionals, values } = parse({ ...EXPORT, stage: { type: "string" } });
    const project = await openProject();
    const [x = 0, y = 0, w = 0, h = 0] = (values.stage ?? "").split(",").map(Number);
    await overlaps(project, openVideo(project, positionals[0]), values.export, values.stage === undefined ? undefined : { x, y, w, h });
  },
  retime: async () => {
    const { positionals, values } = parse({ hold: { type: "string", default: "3" } });
    const [timeline, before, after, slug] = positionals;
    const usage = "retime <timeline> <old-edits> <new-edits> [video]";
    const files = [need(timeline, usage), need(before, usage), need(after, usage)] as const;
    await retime(openVideo(await openProject(), slug), ...files, numberOf("hold", values.hold, 0, 600));
  },
  clavid: async () => {
    const { positionals, values } = parse({ presenter: { type: "string" }, voice: { type: "string" } });
    const { presenter, voice: sound } = values;
    if ((presenter === undefined) !== (sound === undefined)) throw new UserError("Give --presenter and --voice together");
    const project = await openProject();
    await clavid(project, openVideo(project, positionals[0]), presenter && sound ? { presenter, voice: sound } : undefined);
  },
  "presenter-proxy": async () => {
    const { positionals, values } = parse({ recording: { type: "string", default: "public/presenter.mp4" } });
    const project = await openProject();
    await presenterProxy(project, openVideo(project, positionals[0]), values.recording);
  },
  teleprompter: async () => {
    const [first, second] = parse({}).positionals;
    const action = TELEPROMPTER_ACTIONS.find((known) => known === first);
    const project = await openProject();
    await teleprompter(project, action ?? TELEPROMPTER_ACTIONS[0], action === undefined ? first : second, extra);
  },
  setup: async () => {
    const { values } = parse(SETUP_OPTIONS);
    if (values.help) return print(`Usage: sabbura setup [options]\n\n${SETUP_HELP}`);
    const interactive = !values.yes && process.stdin.isTTY === true;
    if (!interactive && !values.yes) throw new UserError(`This is not a terminal. Give the settings as flags and add --yes, or edit ${CONFIG_FILE}`);
    const flags = parseFlags(values);
    await setup(await openProject(), flags, interactive);
  },
  doctor: async () => doctor(await openProject()),
};

const ALIASES: Record<string, string> = { "--help": "help", "-h": "help", "--version": "version", "-v": "version" };

const main = async () => {
  const command = commands[ALIASES[name] ?? name];
  if (!command) throw new UserError(`There is no command "${name}". See them all with: sabbura help`);
  if (args.includes("--help") && name !== "setup") return print(HELP);
  await command();
};

main().catch((cause: unknown) => {
  if (cause instanceof Cancelled) p.cancel("Stopped. Nothing was changed");
  else log.error(cause instanceof Error ? cause.message : String(cause));
  if (process.env.SABBURA_DEBUG && cause instanceof Error) process.stderr.write(`${cause.stack}\n`);
  process.exitCode = 1;
});
