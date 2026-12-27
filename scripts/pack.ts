/**
 * Writes the packages' tarballs to dist/, after checking what is inside each one. Packing builds each package first.
 * Usage: bun scripts/pack.ts [other folder]
 */
import { $ } from "bun";
import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = join(import.meta.dir, "..");
const OUT = resolve(process.argv[2] ?? join(ROOT, "dist"));
const FOLDERS = ["handwriting", "teleprompter", "create-sabbura"] as const;
const REQUIRED = ["package/package.json", "package/README.md", "package/LICENSE", "package/NOTICE"];

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const folder of FOLDERS) {
  const cwd = join(ROOT, "packages", folder);
  const { name, version }: { name: string; version: string } = await Bun.file(join(cwd, "package.json")).json();
  await $`bun pm pack --destination ${OUT} --quiet`.cwd(cwd).quiet();
  const tarball = join(OUT, `${name}-${version}.tgz`);
  const files = (await $`tar -tzf ${tarball}`.text()).trim().split("\n");
  const missing = REQUIRED.filter((file) => !files.includes(file));
  if (missing.length > 0) throw new Error(`${name} is packed without ${missing.join(", ")}`);
  const manifest = await $`tar -xzOf ${tarball} package/package.json`.text();
  if (manifest.includes("workspace:")) throw new Error(`${name} still points at a workspace package`);
  process.stdout.write(`${tarball}  ${files.length} files, ${Math.round(Bun.file(tarball).size / 1024)} KB\n`);
}
