import { readFile } from "node:fs/promises";
import { highlight } from "fumadocs-core/highlight";
import type { Metadata } from "next";
import Link from "next/link";
import { Command } from "@/components/home/command";
import { LiveBoard } from "@/components/home/live-board";
import { Strokes } from "@/components/home/strokes";
import snippet from "@/data/snippet.json";
import { basePath, gitConfig } from "@/lib/shared";
import styles from "./page.module.css";

const REPOSITORY = `https://github.com/${gitConfig.user}/${gitConfig.repo}`;
const INSTALL = "npm create sabbura@latest my-video";

export const metadata: Metadata = {
  title: { absolute: "Sabbura: handwritten blackboard videos from code" },
  openGraph: { images: `${basePath}/media/water-cycle.jpg` },
};

const CLIPS = [
  { file: "water-cycle-arabic", caption: "The board above in Arabic, as an mp4", source: "examples/water-cycle" },
  { file: "living-diagram", caption: "A diagram that keeps moving after it is drawn", source: "examples/poc-motion" },
] as const;

const FEATURES = [
  { name: "Writes by hand", text: "Every letter, box and arrow is a pen stroke, timed by its length. Arabic letters join as they should." },
  { name: "Follows a voice", text: "Tie a drawing to a word and the pen starts when you say it. Use your own recording, or a voice made by ElevenLabs." },
  { name: "Shows you", text: "Record yourself and you appear in a circle in the corner, or full screen for the lines you choose." },
  { name: "Moves around", text: "A camera can travel over a board bigger than the screen, and drawings can glow or flow." },
  { name: "Holds your script", text: "The teleprompter shows your lines while you record, and saves what you change as a new version." },
  { name: "Fits the screen", text: "Landscape, vertical or square, at 24 to 60 frames a second, on a black, slate or blueprint board." },
] as const;

const NEEDS = [
  "Node.js 22.18 or newer. Bun, pnpm and yarn work too.",
  "About 900 MB of disk for a project. Half of it is the browser that the first render downloads (about 95 MB to download).",
  "An ElevenLabs key only if you want a made voice.",
  "A Cloudflare token only if you want drawings to follow the words of your own recording.",
] as const;

const LIMITS = [
  "Boards are written in TypeScript. There is no drawing screen.",
  "It writes English and Arabic. Other alphabets have no pen font yet.",
  "Videos are made on your own computer, and take longer to make than to play. A 12 second one took half a minute on a laptop.",
  "This is an alpha version: names and settings can still change.",
] as const;

export default async function HomePage() {
  const code = await readFile("data/snippet.txt", "utf8");
  const highlighted = await highlight(code.trim(), { lang: "ts", theme: "everforest-dark" });
  return (
    <main>
      <section className={styles.board}>
        <div className={styles.intro}>
          <h1 className={styles.title}>Videos that write themselves on a blackboard</h1>
          <div className={styles.start}>
            <p>Sabbura is open source code. You describe a board in a TypeScript file, and it makes a video of a hand drawing it.</p>
            <Command>{INSTALL}</Command>
          </div>
        </div>
        <LiveBoard />
      </section>

      <div className={styles.wall}>
        <section aria-labelledby="videos">
          <h2 id="videos">The result is a video file</h2>
          <p className={styles.lead}>These two come from the examples in the repository. The only sound is the pen, and the code makes that too.</p>
          <div className={styles.clips}>
            {CLIPS.map(({ file, caption, source }) => (
              <figure key={file}>
                <video controls preload="none" playsInline poster={`${basePath}/media/${file}.jpg`} width={1280} height={720} aria-label={caption}>
                  <source src={`${basePath}/media/${file}.mp4`} type="video/mp4" />
                </video>
                <figcaption>
                  {caption}, from <a href={`${REPOSITORY}/tree/${gitConfig.branch}/${source}`}>{source}</a>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section aria-labelledby="code">
          <h2 id="code">A board is a list of steps</h2>
          <p className={styles.lead}>The pen draws them in order. This file makes the drawing under it.</p>
          <div className={styles.sample}>
            <div className={styles.code} role="region" aria-label="Code of the drawing" tabIndex={0}>
              {highlighted}
            </div>
            <div className={styles.result}>
              <Strokes strokes={snippet} width={900} height={200} label="A box with board.ts in it, an arrow, video.mp4, and a check mark" />
            </div>
          </div>
        </section>

        <section aria-labelledby="does">
          <h2 id="does">What it does</h2>
          <dl className={styles.features}>
            {FEATURES.map(({ name, text }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <div className={styles.pair}>
          <section aria-labelledby="needs">
            <h2 id="needs">What it needs</h2>
            <ul>
              {NEEDS.map((need) => (
                <li key={need}>{need}</li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="limits">
            <h2 id="limits">Its limits</h2>
            <ul>
              {LIMITS.map((limit) => (
                <li key={limit}>{limit}</li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="change">
          <h2 id="change">Use it, change it</h2>
          <p className={styles.lead}>
            The setup asks a few questions, and every answer is a line in <code>sabbura.config.ts</code> that you can change later. Start with{" "}
            <Link href="/docs/get-started">Get started</Link>, see <Link href="/docs/configuration">every setting</Link>, or read{" "}
            <Link href="/docs/development">how to change the code</Link>.
          </p>
          <p className={styles.lead}>
            Sabbura is <a href={`${REPOSITORY}/blob/${gitConfig.branch}/LICENSE`}>Apache-2.0</a>. It runs on Remotion, which has{" "}
            <a href="https://www.remotion.dev/license">its own licence</a>: free for people and small teams, paid for larger companies.
          </p>
        </section>
      </div>
    </main>
  );
}
