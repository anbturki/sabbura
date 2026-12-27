# Sabbura

Sabbura (سبورة, Arabic for blackboard) is open source code that makes handwritten videos. You describe a board in a TypeScript file, and it writes it stroke by stroke with coloured pens, in English or Arabic. The result is an mp4, made on your own computer.

![A blackboard drawing of the water cycle, made by Sabbura](site/public/media/water-cycle.jpg)

```bash
npm create sabbura@latest my-video
```

You need [Node.js](https://nodejs.org) 22.18 or newer. With Bun: `bun create sabbura my-video`. The first render downloads a browser to draw with, about 95 MB. On Linux, install [the libraries that browser needs](https://www.remotion.dev/docs/miscellaneous/linux-dependencies) first.

How to use it, every setting, and the limits: [sabbura.aliturki.com](https://sabbura.aliturki.com).

## Develop

You need [Bun](https://bun.sh) 1.4.2 or newer.

```bash
bun install
bun run build
bun run sabbura dev water-cycle    # preview an example
bun run typecheck
bun run test
```

[Development](https://sabbura.aliturki.com/docs/development) says where everything is.

## Licence

Sabbura is [Apache-2.0](LICENSE). Fonts, icons and ported code keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Sabbura runs on [Remotion](https://www.remotion.dev/license), which has its own licence: some companies need a paid one.
