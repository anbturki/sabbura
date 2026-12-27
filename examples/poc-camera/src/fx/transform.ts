import { parsePath, reduceInstructions, serializeInstructions, type ReducedInstruction } from "@remotion/paths";

/** Scales about the origin, then translates. `reduceInstructions` turns arcs and relative commands into absolute M/L/C/Z first. */
export const transformPath = (d: string, scale: number, dx: number, dy: number) => {
  const at = (x: number, y: number) => ({ x: x * scale + dx, y: y * scale + dy });
  const moved = reduceInstructions(parsePath(d)).map((ins): ReducedInstruction => {
    switch (ins.type) {
      case "M":
      case "L":
        return { type: ins.type, ...at(ins.x, ins.y) };
      case "C": {
        const cp1 = at(ins.cp1x, ins.cp1y);
        const cp2 = at(ins.cp2x, ins.cp2y);
        return { type: "C", cp1x: cp1.x, cp1y: cp1.y, cp2x: cp2.x, cp2y: cp2.y, ...at(ins.x, ins.y) };
      }
      case "Z":
        return ins;
    }
  });
  return serializeInstructions(moved);
};
