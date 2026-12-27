/** Builds what the packages publish: the command line programs for Node, and the teleprompter's page. */
import { $ } from "bun";
import { chmod, rm } from "node:fs/promises";
import { join } from "node:path";

// `bun test` sets NODE_ENV=test, which would put the development React in the page.
process.env.NODE_ENV = "production";

const PACKAGES = join(import.meta.dir, "..", "packages");
const FOLDERS = ["handwriting", "create-sabbura", "teleprompter"] as const;
type Folder = (typeof FOLDERS)[number];

/** The first entry of each package is its command. */
const PROGRAMS: Record<Folder, Record<string, string>> = {
  handwriting: { cli: "cli/index.ts", "local-only": "cli/local-only.ts" },
  "create-sabbura": { index: "src/index.ts" },
  teleprompter: { cli: "scripts/cli.ts" },
};

type Manifest = { dependencies?: Record<string, string>; peerDependencies?: Record<string, string> };

/** Bundles a package's programs; what the package lists as a dependency is installed, not copied in. */
const program = async (folder: Folder) => {
  const root = join(PACKAGES, folder);
  const manifest: Manifest = await Bun.file(join(root, "package.json")).json();
  const external = Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies }).flatMap((name) => [name, `${name}/*`]);
  await rm(join(root, "dist"), { recursive: true, force: true });
  for (const [name, entry] of Object.entries(PROGRAMS[folder])) {
    const result = await Bun.build({
      entrypoints: [join(root, entry)],
      outdir: join(root, "dist"),
      naming: { entry: `${name}.js`, chunk: "[name]-[hash].js" },
      target: "node",
      format: "esm",
      splitting: true,
      external,
      define: { "process.env.NODE_ENV": '"production"' },
    });
    if (!result.success) throw new AggregateError(result.logs, `${folder} did not build`);
    await chmod(join(root, "dist", `${name}.js`), 0o755);
  }
};

/** https://bun.com/docs/bundler/standalone-html: one .html with every script, stylesheet and font in it. */
const page = async () => {
  const cwd = join(PACKAGES, "teleprompter");
  await $`bun build --compile --target=browser --production ./app/index.html --outdir=dist/page`.cwd(cwd).quiet();
  await $`mv dist/page/index.html dist/page.html && rm -r dist/page`.cwd(cwd);
};

const asked = FOLDERS.filter((folder) => process.argv.slice(2).includes(folder));
for (const folder of asked.length > 0 ? asked : FOLDERS) {
  await program(folder);
  if (folder === "teleprompter") await page();
}
