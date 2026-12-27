import * as p from "@clack/prompts";

export const log = p.log;
/** A command's result, one line at a time, so it can be piped. */
export const print = (line: string) => process.stdout.write(`${line}\n`);
