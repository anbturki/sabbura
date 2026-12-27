/** One Lucide icon node on its 24x24 grid. */
export type IconNode =
  | readonly ["path", { d: string }]
  | readonly ["circle", { cx: number; cy: number; r: number }]
  | readonly ["rect", { x: number; y: number; width: number; height: number; rx?: number }]
  | readonly ["line", { x1: number; y1: number; x2: number; y2: number }];
