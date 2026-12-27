# Board Styles

One board script (the client/server reference, `src/board.ts`) rendered in six looks. Colours in the script are semantic roles, never hex values; a theme decides what each role looks like.

```bash
bun run typecheck
bunx remotion render src/index.ts StylesCompare out/poc-styles-compare.mp4 --concurrency=4   # main deliverable, 13.8 s
bunx remotion still src/index.ts StylesChalk out/stills/final-chalk.png --frame=-1
```

| Composition | Length | What it is |
|---|---|---|
| `StylesCompare` | 13.8 s | 1.7 s cut per theme (the last strokes draw, then the finished board), then a 3x2 grid of every finished board |
| `StylesDark` | 44.1 s | Baseline: the engine's black tablet and `INK` palette, unchanged |
| `StylesChalk` | 44.1 s | Green-black slate with smudge clouds, dust grain and vignette; chalk strokes (displaced edge + noise holes), dusty pastel colours, 1.45x width |
| `StylesPaper` | 44.1 s | Cream notebook paper with blue rules every 54 px (the title sits on the first rule) and a red margin at x 108; black/blue/green/red ballpoint, 0.8x width |
| `StylesBlueprint` | 44.1 s | Blueprint blue with a 24 px minor / 120 px major grid, mottling and vignette; white and pale cyan technical pen, 0.8x width |
| `StylesNeon` | 44.1 s | Near-black with a purple haze; every stroke gets a tight and a wide glow plus a whitened core |
| `StylesFills` | 47.1 s | Excalidraw-like: off-white with a dot grid, Excalidraw ink colours; Client gets a blue hachure fill, Server a solid yellow fill (wiped in), Database a green hachure fill, each right after its outline |

Final-frame stills: `out/stills/final-<theme>.png`; the grid: `out/stills/compare-grid.png`; fills mid-animation: `out/stills/fills-mid.png`.

## Theme API

All of it lives in `src/fx/`, one file per feature, built on the engine's own types (`Stroke`, `Step`, `Plan`, `INK`).

| File | Exports |
|---|---|
| `fx/roles.ts` | `ROLES`, `Role`, `STRUCTURE ... DETAIL`, `ROLE_INK: Record<Role, Ink>`, `roleOf(color: Ink): Role`, `rolePen(role: Role, width = 4.5): Pen`, `Palette = Record<Role, string>` |
| `fx/theme.ts` | `THEME_NAMES`, `ThemeName`, `DARK ... FILLS`, `Theme`, `TextureProps`, `FilterProps`, `fillColor(theme, role): string` |
| `fx/themes/*.tsx` | one adapter per look (`dark`, `chalk`, `paper`, `blueprint`, `neon`, `fills`); `fx/themes/index.ts` exports `THEMES: Record<ThemeName, Theme>` |
| `fx/textures.tsx` | `Noise` (seeded feTurbulence painted as one colour) and `Vignette`, shared by texture adapters |
| `fx/fill.ts` | `FX_STEP_KINDS`, `FILL_STYLES` (`hachure`, `cross-hatch`, `zigzag`, `solid`), `FillStep`, `fill(area, role, { style?, seconds = 0.9, gap = 0.1 })`, `isFill`, `rectArea(rect, inset?)`, `cylinderArea(rect)`, `FillLook`, `fillShape(step, look): { solid, strokes }` |
| `fx/themed-plan.ts` | `FxStep = Step \| FillStep`, `TimedFill`, `ThemedPlan = Plan & { fills }`, `planThemed(steps, theme, fps): ThemedPlan` |
| `fx/ThemedBoard.tsx` | `<ThemedBoard plan theme frame? showNib? />` |

```ts
type Theme = {
  name: ThemeName;
  label: string;
  background: { color: string; Texture?: React.FC<TextureProps> };   // TextureProps = { id, width, height }
  ink: Record<Role, string>;
  stroke: { widthScale: number; opacity: number; Filter?: React.FC<FilterProps> };  // one <filter id> over the whole ink layer
  nib: { color: string; radius: number; glow: boolean };              // radius is a multiple of the stroke width
  packet: { radius: number; glow: number };
  fill: (FillLook & { opacity: number; palette: Partial<Record<Role, string>> }) | null;  // null drops every fill step
};
```

How it works:

- **Roles ride on INK.** `rolePen(STRUCTURE)` returns the engine's `INK.white`, and so on, one-to-one. The engine and its `Stroke` type are untouched; `ThemedBoard` reads the role back with `roleOf(stroke.color)` and paints `theme.ink[role]`.
- **Fills are a new step kind without forking `plan()`.** `planThemed` swaps every fill for a `pause` of the same length, calls the engine's `plan`, then times each fill from the plan of the steps before it. A theme with `fill: null` drops the fill steps entirely, so it has no dead time (hence 44.1 s vs 47.1 s).
- **Layers**, bottom to top: background colour, `Texture`, fills (pattern fills draw like ink, solid fills wipe left to right), ink group (with `Filter` and `opacity`), travelling dots, nib.
- **Ids are prefixed by theme name**, so several boards render on one page (the grid).
- **`frame` override** lets one composition show any moment of a board (the cuts and the grid).

## Limitations

- **Font is fixed per script**, not per theme: `write()` lays text out when the script is built. A chalk or blueprint theme would want its own hand (a print font for blueprint); that needs the script to be a function of the theme, or text strokes to be laid out at plan time.
- **Stroke geometry is the same in every theme**; only colour, width and filter change. Roughness and pen behaviour (ballpoint taper, chalk pressure) are not themeable yet.
- **Chalk is about 2.3x slower to render** (44 s vs 19 s wall time for the 44 s video at `--concurrency=4`) because of the full-frame turbulence filters. Other themes were not timed.
- **Neon glow is shared by the whole ink layer**, so where two colours cross the halos mix. Fine at this density, muddy on a crowded board.
- **Fill areas are hand-given** (`rectArea`, `cylinderArea`), not derived from the shape. A `box()` that also returns its area would remove that.
- **Solid fill is flat**: roughjs adds almost no wobble to a 4-point rectangle, so it reads cleaner than the outline. Excalidraw looks the same, but a slight jitter would match the hand better.
- **Hachure behind in-box text** lowers contrast a little; keep labels in hachured boxes dark and large.
- **Compare composition** renders every board at the full size and scales it down, which costs six board renders per grid frame.
