# Moving Canvas

A 51 s handwritten video about DNS resolution, drawn on a 3840x2160 board that the camera moves around (output is 1920x1080). It tests four engine features. Each one lives in `src/fx/` and could move into `sabbura` without changing anything already there.

```bash
bun run typecheck
bunx remotion still src/index.ts PocCamera out/stills/final.png --frame=-1
bunx remotion render src/index.ts PocCamera out/poc-camera.mp4 --concurrency=4
```

## Features

| # | Feature | What you see | Files |
|---|---|---|---|
| 1 | Moving canvas: `focus` steps plus auto-follow | The view starts on the title, then pans whenever the next ink would land within 50 px of the frame edge. The pen waits while the camera moves, the way you pan an iPad canvas before drawing. A long pan zooms out slightly on the way and back in. A faint world-anchored dot grid (7 % white) makes movement over empty board visible. | `fx/camera.ts`, `fx/canvas-plan.ts`, `fx/canvas-board.tsx` |
| 2 | Zoom into a box: `nest` | The camera dives about 2.5x into the Resolver box. A cache table, "example.com? / not cached" and an arrow are written at normal size, then the camera comes back out. At the end it dives in again to write the saved `example.com 93.184.216.34` row. | `fx/nest.ts`, `fx/camera.ts` (`padded`) |
| 3 | Final pull-back | A 2.4 s `focus(WHOLE)` from inside the Resolver out to the whole board, then a 2 s hold. In the overview the cache detail is small, like a real zoomed-out canvas. | `board.ts` (last steps) |
| 4 | Hand-drawn icons | `browser`, `globe`, `server`, `magnifier`, `cloud`: Lucide icon geometry traced through roughjs `generator.path`, drawn in Lucide's own stroke order. | `fx/icons.ts`, `fx/transform.ts` |

### Stroke width under zoom: ink scales with the board (on purpose)

- Ink lives in board units, like on a real infinite canvas. Zooming in makes existing lines thicker, and zooming out makes them thinner.
- Detail inside a nest is drawn with the nest's scale applied to its pen width too (4.5 becomes 1.5 board px at 1/3 scale). Once the camera has dived in, nest ink looks the same as normal ink, and in the overview it reads as fine detail. That contrast is what makes the dive read as "inside".
- Some things are not ink and stay a fixed size on screen: the travel dot (11 px), the pen nib (4 px), glow blur and grid dots. The renderer divides their size by `camera.zoom`. A world-sized dot inside a 3x zoom would look like a ball.
- Pen speed is in screen px/s (`screenSpeed`, on by default): a draw step's speed is divided by the current zoom. So writing inside a nest looks no faster than writing anywhere else.

## API

```ts
// fx/camera.ts
type Region = { x: number; y: number; w: number; h: number };
type Camera = { x: number; y: number; zoom: number };            // centre in board px, screen px per board px
type CameraMove = { from: Camera; to: Camera; start: number; end: number };  // frames
regionCamera(region, frame?): Camera                             // fit region into the 1920x1080 frame
visibleRegion(camera, frame?): Region
clampToBoard(camera, board, frame?): Camera
padded(region, factor): Region                                   // grow about centre
zoomPath(from, to, frame?, rho = SQRT2): { at(t): Camera; length: number }  // van Wijk-Nuij
cameraAt(moves, initial, frame, size?): Camera                   // eased (cubic in-out) along zoomPath
viewBoxOf(camera, frame?): string

// fx/canvas-plan.ts
CANVAS_STEP_KINDS = [...STEP_KINDS, "focus"] as const
type FocusStep = { kind: "focus"; region: Region; seconds?: number; gap?: number };
type CanvasStep = Step | FocusStep;
focus(region, seconds?, gap = 0.1): FocusStep                    // no seconds: duration from path length, 0.7-2 s
type CanvasPlan = Plan & { camera: CameraMove[]; initial: Camera; board: Size };
planCanvas(steps: CanvasStep[], fps, { board, start, follow = true, screenSpeed = true }): CanvasPlan

// fx/nest.ts
nest(target: Region, inner: Size = 1920x1080): { region; scale; strokes(s); point(p); path(d) }

// fx/icons.ts
ICON_NAMES; type IconName = "browser" | "globe" | "server" | "magnifier" | "cloud" (derived from the table)
icon(name, cx, cy, size, pen): Stroke[]

// fx/canvas-board.tsx
<CanvasBoard plan={canvasPlan} showNib? grid? />
```

Usage pattern (from `board.ts`):

```ts
const INSIDE = nest({ x: 1030, y: 760, w: 640, h: 360 });       // a 1920x1080 sub-board inside the box
focus(padded(INSIDE.region, 1.2), 1.4),                          // dive, keeping the box edges in view
draw(INSIDE.strokes(write("not cached", { x: 1360, baseline: 650, size: 46, ...pen(INK.red) })), WRITE),
travel(INSIDE.path("M 160 500 L 160 760"), INK.blue, 0.7),
focus(AROUND_RESOLVER),                                          // back out; auto-follow takes over again
```

`planCanvas` runs the engine's own `plan()` on one step at a time, at 1 000 000 fps so frame rounding never adds up, and offsets the results by its own clock. Timing (pen lift, gaps, stroke-length pacing) stays the engine's, with no copy of the formula.

## Limitations

- **Duration 51 s, over the 30-45 s target.** Budget: ink 13 s, pen lifts 12 s (248 strokes at the engine's fixed 0.05 s), camera 10 s, travels 7 s, gaps and pauses 9 s. `board.ts` already writes at 1.8x engine speed (`PACE`) and the content was cut twice. Getting under 45 s means fewer words, or a configurable pen lift in the engine (backlog #9 territory).
- Auto-follow is discrete. It moves before a step, never during one, so a single step wider than the view makes the camera zoom out to fit it (the long `.com` arrow). Continuous nib tracking would need a per-frame camera simulation in the plan.
- Follow keeps a "preferred zoom" from the last `focus`. It cannot tell a step is part of something bigger, so one sheet frame cropped the title while framing the Browser and Resolver. Fine for a POC; a `focus` per scene fixes it where it matters.
- The dive lands on empty board until the nest is drawn. `padded(..., 1.2)` keeps the box sides in frame so the viewer knows where they are; a nest with no surrounding shape would need a pre-drawn outline.
- Nest text written at size 46 is about 15 board px. Fine for vector SVG, but the stills sheet at 0.5 scale cannot show it in the overview (by design it is detail).
- Icons inherit Lucide's 2 px-on-24 proportions. At small sizes the server "lights" (changed from Lucide's zero-length dots to 1.5-unit dashes so a pen can write them) are just ticks.
- `CanvasBoard` renders every stroke every frame (no culling). Fine at 250 strokes, and render speed matched the reference video.

## Third-party notices

- Icon geometry in `src/fx/icons.ts`: [Lucide](https://lucide.dev) 1.48.0 (`app-window`, `globe`, `server`, `search`, `cloud`), ISC License, Copyright (c) 2026 Lucide Icons and Contributors. `server` and `search` derive from [Feather](https://feathericons.com), MIT License, Copyright (c) 2013-present Cole Bemis. Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies. THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
- `zoomPath` in `src/fx/camera.ts` is a port of `interpolateZoom` from [d3-interpolate](https://github.com/d3/d3-interpolate) 3.0.1, ISC License, Copyright 2010-2021 Mike Bostock (same ISC terms as above).
- Engine notices: `../../packages/handwriting/README.md`.
