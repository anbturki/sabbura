/** The local server's paths, shared by the server and the page so the two cannot drift. */
export const ROUTES = {
  scripts: "/scripts",
  manifest: "/manifest",
  card: "/cards/:card",
  versions: "/cards/:card/versions",
  deleted: "/cards/:card/deleted",
  suggestion: "/cards/:card/suggestions/:suggestion",
  accepted: "/cards/:card/suggestions/:suggestion/accepted",
  active: "/cards/:card/active",
  notes: "/cards/:card/notes",
  note: "/cards/:card/notes/:note",
  resolved: "/cards/:card/notes/:note/resolved",
} as const;

type CardRoute = Exclude<(typeof ROUTES)[keyof typeof ROUTES], typeof ROUTES.manifest | typeof ROUTES.scripts>;

export const cardPath = (route: CardRoute, card: number) => route.replace(":card", String(card));

export const notePath = (route: typeof ROUTES.note | typeof ROUTES.resolved, card: number, note: string) => cardPath(route, card).replace(":note", encodeURIComponent(note));

export const suggestionPath = (route: typeof ROUTES.suggestion | typeof ROUTES.accepted, card: number, suggestion: string) =>
  cardPath(route, card).replace(":suggestion", encodeURIComponent(suggestion));
