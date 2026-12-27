import { lstatSync } from "node:fs";

/** Refuses paths that are links, so an edit is never written somewhere else. */
export const refuseLinks = (...paths: string[]) => {
  const link = paths.find((path) => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink());
  if (link !== undefined) throw new Error(`${link} is a link to another place. Put a real file or folder in its place`);
};
