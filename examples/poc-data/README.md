# Charts and Counters

Proves four data features for the handwritten engine: a timeline, a bar chart, a ticking counter and a line chart with a threshold. Three boards play in sequence, each fading to black before the next. All data is labelled "example data".

```bash
bun run typecheck
bunx remotion render src/index.ts PocData out/poc-data.mp4 --concurrency=4               # 45.8 s, 1920x1080, 30 fps
bunx remotion render src/index.ts PocDataCounterModes out/counter-modes.mp4 --concurrency=4  # the 3 counter modes compared
```

| Board | File | Shows |
|---|---|---|
| 1 "How an app grows" (15 s) | `src/boards/timeline.ts` | white axis with an arrowhead, gray year ticks 2019-2025, blue growth curve drawn in pieces, gray dashed milestones with 2-line pink labels written as the curve reaches them, yellow circle + callout on 2023, yellow arrow + "what next?" at the end |
| 2 "Sign-ups per day" (13.6 s) | `src/boards/bars.ts` | 5 bars: white 3-sided outline, then a blue (or pink, for the top bar) hachure scribble fill, then the value on top; yellow loop round the top value |
| 3 "When traffic grows" (17 s) | `src/boards/traffic.ts` | server box with a green arrow; a green counter `1,000` to `50,000 req/s` that rewrites only the digits that change, with a dot sent along the arrow on each tick; CPU line chart, red dashed "limit", the blue line crossing it, a yellow loop at the real crossing point plus "add servers here" |

## API (all in `src/fx/`, one file per feature)

| File | Exports |
|---|---|
| `rough.ts` | `ROUGH`, `generator`, `strokesOf(drawable, pen): Stroke[]` (the engine's private helpers, same seed 7) |
| `text.ts` | `writeLines(lines: string[], options: TextOptions, lineGap = size * 1.45): Stroke[]` |
| `dashed.ts` | `dashedLine(from: Point, to: Point, pen: Pen, { dash = 18, gap = 13 }?): Stroke[]`: one stroke per dash, ends land on a dash |
| `hachure.ts` | `hachureRect(x, y, w, h, pen, { gap = 16, angle = -41 }?): Stroke[]`: roughjs `fillStyle: "hachure"` lines joined back and forth into **one** stroke |
| `sample.ts` | `lengthAtX(stroke, x)`, `pointAtX(stroke, x): Point`, `firstCrossing(stroke, y): Point \| undefined`, `slice(stroke, from, to): Stroke`, `splitAtX(stroke, xs): Stroke[]`: measure the drawn (wobbly) path, not the data |
| `chart.ts` | `scale(domain, range) => (v) => px`, `xAxis(opts): AxisParts`, `yAxis(opts): AxisParts` (`{ axis, ticks, labels }`), `dataCurve(points, pen, roughness = 0.35): Stroke[]` |
| `timeline.ts` | `milestone({ x, bottom, top, lines, pen, labelPen, labelSize? }): { marker, label }` |
| `barChart.ts` | `barChart(opts): { base, bars: { outline, fill, value, label, top }[] }` (per-bar `fill` pen override) |
| `counter.ts` | `count(values: string[], opts: CountOptions): CountStep`, `planCount`, `thousands(n)`, `COUNTER_MODES = ["digits", "redraw", "fade"]`. Options: `x` (right edge), `baseline`, `size`, pen, `mode`, `hold`, `speed`, `tickSpeed`, `suffix: Stroke[]`, `pulse: { path, color, seconds }` |
| `lift.ts` | `drawLift(strokes, speed, lift = 0.02, gap = 0.12): LiftStep`: the engine's `draw` with the pen-lift pause as a parameter |
| `types.ts` | `FX_STEP_KINDS = ["count", "draw-lift"]`, `REVEALS = ["draw", "fade"]`, `TransientStroke = TimedStroke & { reveal; out? }`, `FxPlan = Plan & { transient }`, `OUT_FRAMES` |
| `plan.ts` | `FxStep = Step \| CountStep \| LiftStep`, `fxPlan(steps, fps): FxPlan`: engine steps go through the engine's own `plan()` one at a time and are shifted, so their timing is the engine's |
| `FxBoard.tsx` | `<FxBoard plan={fxPlan} />`: the engine `<Board>` plus a layer for strokes that can fade out again, with its own nib |
| `boards.tsx` | `<BoardSequence plans={FxPlan[]} fade={frames} />`, `boardsLength(plans, fade)` |

## Limitations

- Steps run one after another. A counter cannot tick while a line draws; that needs a parallel or "at" step.
- Dashed lines cost a pen lift per dash (fine at 13 dashes; a 1,500 px dashed line takes about 1.5 s).
- `hachureRect` fills rectangles only. Ellipses and polygons would need the same join on `generator.ellipse`/`polygon`.
- Counter digit slots use the mean digit width, so a `1` sits in a slightly wide slot. Values are right-aligned; a left-aligned counter would move its units digit.
- In `digits` mode the old digit fades over 5 frames while the new one is written, so the two overlap briefly. That reads as a hand correcting the number, but it is visible on a still.
- `xAxis` labels go only below the axis, and `yAxis` labels only to the left. `dataCurve` is Catmull-Rom, so it can overshoot sharp data. The crossing helpers read the drawn curve, which is why the loop lands on the line, but for the same reason they are not exact data values.
- The timing constants are faster than the engine's (`WRITE 1500`, `SKETCH 2600`, lift 0.02 s), so three boards fit in about 46 s. At the engine's default speeds the same boards took 83 s.
- `bunx remotion` prints a version mismatch warning: the scaffold pins `@remotion/eslint-config-flat` to 4.0.534 and everything else to 4.0.533. It is harmless, but `new-video.ts` should pin it too.
