import { lstatSync } from "node:fs";
import { join, relative, sep } from "node:path";

const isLink = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true;

/** Refuses a path inside `root` that goes through a link, so nothing is ever written somewhere else. */
export const refuseLinks = (root: string, path: string) => {
  let current = root;
  for (const part of relative(root, path).split(sep)) {
    current = join(current, part);
    if (isLink(current)) throw new Error(`${current} is a link to another place, so nothing was written there. Put a real file or folder in its place`);
  }
};
