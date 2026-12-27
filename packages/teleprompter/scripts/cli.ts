#!/usr/bin/env node

const COMMANDS = {
  serve: () => import("./serve"),
  page: () => import("./build"),
  export: () => import("./export"),
  mcp: () => import("./mcp"),
} as const;

const names = Object.keys(COMMANDS) as (keyof typeof COMMANDS)[];
// Each command reads its own arguments from process.argv, so the command's name is taken out first.
const [name] = process.argv.splice(2, 1);
const command = names.find((known) => known === name);

if (!command) {
  process.stderr.write(`usage: sabbura-teleprompter <${names.join("|")}> ...\n`);
  process.exit(1);
}
try {
  await COMMANDS[command]();
} catch (cause) {
  process.stderr.write(`${cause instanceof Error ? cause.message : String(cause)}\n`);
  process.exit(1);
}
