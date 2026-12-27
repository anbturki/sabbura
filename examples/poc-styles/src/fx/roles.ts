import { INK, type Ink, type Pen } from "sabbura";

export const ROLES = ["structure", "annotation", "request", "response", "secondary", "error", "detail"] as const;
export type Role = (typeof ROLES)[number];
export const [STRUCTURE, ANNOTATION, REQUEST, RESPONSE, SECONDARY, ERROR, DETAIL] = ROLES;

/**
 * Each role is carried through the engine as one INK colour, so strokes keep the engine's `Stroke` type.
 * The mapping must stay one-to-one: a theme recolours a stroke by reading its role back from its INK.
 */
export const ROLE_INK: Record<Role, Ink> = {
  structure: INK.white,
  annotation: INK.yellow,
  request: INK.green,
  response: INK.pink,
  secondary: INK.blue,
  error: INK.red,
  detail: INK.gray,
};

const ROLE_BY_INK = new Map<Ink, Role>(ROLES.map((role) => [ROLE_INK[role], role]));

export const roleOf = (color: Ink): Role => {
  const role = ROLE_BY_INK.get(color);
  if (!role) throw new Error(`No role is mapped to ink ${color}`);
  return role;
};

export const rolePen = (role: Role, width = 4.5): Pen => ({ color: ROLE_INK[role], width });

export type Palette = Record<Role, string>;
