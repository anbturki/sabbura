import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { appendFile, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..");
const CTRL_C = "\x03";
const MINUTES = 60_000;

let work: string;
let packed: string;
let creator: string;

const run = async (cwd: string, ...command: string[]) => {
  const child = Bun.spawn(command, { cwd, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const [out, problems, code] = await Promise.all([child.stdout.text(), child.stderr.text(), child.exited]);
  return { code, text: out + problems };
};

const succeed = async (cwd: string, ...command: string[]) => {
  const { code, text } = await run(cwd, ...command);
  if (code !== 0) throw new Error(`${command.join(" ")} stopped with ${code}\n${text}`);
};

const tarball = async (name: string) => {
  const file = (await readdir(packed)).find((entry) => new RegExp(`^${name}-\\d.*\\.tgz$`).test(entry));
  if (!file) throw new Error(`${name} is not packed`);
  return join(packed, file);
};

const FAKE_KEY = "fake-key-for-the-test";
const PREVIEW = "http://127.0.0.1:3029";

const answered = async (url: string, init?: RequestInit) => {
  for (let tries = 0; tries < 60; tries++) {
    const response = await fetch(url, init).catch(() => undefined);
    if (response && response.status !== 503) return response;
    await Bun.sleep(500);
  }
  throw new Error(`${url} did not answer`);
};

/** Keys in every place they can be, and none of them on the preview's page or in its code. */
const expectPrivatePreview = async (project: string) => {
  await writeFile(join(project, ".env"), `ELEVENLABS_API_KEY=${FAKE_KEY}\n`);
  await writeFile(join(project, ".env.sabbura"), `CLOUDFLARE_API_TOKEN=${FAKE_KEY}\n`);
  const preview = Bun.spawn(["node", "node_modules/sabbura/dist/cli.js", "dev", "--", "--no-open"], {
    cwd: project,
    env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: FAKE_KEY },
    stdout: "ignore",
    stderr: "ignore",
  });
  try {
    const page = await (await answered(PREVIEW)).text();
    expect(page).toContain("window.process");
    expect(page).not.toContain(FAKE_KEY);
    expect(await (await answered(`${PREVIEW}/bundle.js`)).text()).not.toContain(FAKE_KEY);
    expect((await answered(PREVIEW, { headers: { Host: "elsewhere.example" } })).status).toBe(403);
    expect((await answered(PREVIEW, { headers: { Origin: "http://elsewhere.example" } })).status).toBe(403);
    const outside = Object.values(networkInterfaces()).flatMap((all) => all ?? []).find((one) => one.family === "IPv4" && !one.internal);
    if (outside) await expect(fetch(`http://${outside.address}:3029`)).rejects.toThrow();
  } finally {
    preview.kill();
    await preview.exited;
    await rm(join(project, ".env"));
    await rm(join(project, ".env.sabbura"));
  }
};

beforeAll(async () => {
  work = await mkdtemp(join(tmpdir(), "sabbura-create-"));
  packed = join(work, "packed");
  await succeed(ROOT, "bun", "scripts/pack.ts", packed);
  await writeFile(join(work, "package.json"), "{}");
  await succeed(work, "npm", "install", "--no-audit", "--no-fund", await tarball("create-sabbura"));
  creator = join(work, "node_modules", "create-sabbura", "dist", "index.js");
}, 5 * MINUTES);

afterAll(() => rm(work, { recursive: true, force: true }));

test(
  "a project made from the packed files draws a video, and setting it up again keeps what the person wrote",
  async () => {
    await succeed(work, "node", creator, "board", "--yes", "--no-install", "--language", "ar", "--shape", "square", "--teleprompter");
    const project = join(work, "board");
    const manifestPath = join(project, "package.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    manifest.dependencies.sabbura = `file:${await tarball("sabbura")}`;
    manifest.dependencies["sabbura-teleprompter"] = `file:${await tarball("sabbura-teleprompter")}`;
    await writeFile(manifestPath, JSON.stringify(manifest));
    await succeed(project, "npm", "install", "--no-audit", "--no-fund");
    await succeed(project, "npm", "run", "typecheck");
    await succeed(project, "npx", "sabbura", "render", "--", "--frames=0-20", "--scale=0.25");
    const [slug = ""] = await readdir(join(project, "videos"));
    expect((await stat(join(project, "videos", slug, "out", `${slug}.mp4`))).size).toBeGreaterThan(1000);
    await expectPrivatePreview(project);

    const configPath = join(project, "sabbura.config.ts");
    const config = await readFile(configPath, "utf8");
    await writeFile(configPath, config.replace("defineConfig({", "defineConfig({\n  // mine\n  sound: { volume: 0.1 },"));
    await appendFile(join(project, ".env.sabbura"), "OTHER=kept\n");
    await succeed(project, "npx", "sabbura", "setup", "--yes", "--board", "slate");
    const updated = await readFile(configPath, "utf8");
    expect(updated).toContain("// mine\n  sound: { volume: 0.1 }");
    expect(updated).toContain('board: { color: "slate" }');
    expect(updated).toContain('language: "ar"');
    expect(await readFile(join(project, ".env.sabbura"), "utf8")).toBe("OTHER=kept\n");
  },
  10 * MINUTES,
);

test("stopping half way writes nothing", async () => {
  let screen = "";
  let asked = false;
  const child = Bun.spawn(["node", creator, "stopped", "--title", "Rain"], {
    cwd: work,
    terminal: {
      cols: 100,
      rows: 40,
      data: (terminal, chunk) => {
        screen += new TextDecoder().decode(chunk);
        if (asked || !screen.includes("Which language")) return;
        asked = true;
        // The question is on screen a moment before keys are read.
        setTimeout(() => terminal.write(CTRL_C), 500);
      },
    },
  });
  expect(await child.exited).toBe(1);
  child.terminal?.close();
  expect(screen).toContain("Nothing was written");
  expect(existsSync(join(work, "stopped"))).toBe(false);
}, MINUTES);
