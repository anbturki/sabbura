import { createGetUrl } from "fumadocs-core/source";

export const appName = "Sabbura";
export const docsRoute = "/docs";
export const docsImageRoute = "/og/docs";

export const gitConfig = {
  user: "anbturki",
  repo: "sabbura",
  branch: "main",
};

export const basePath = process.env.NEXT_PUBLIC_DOCS_BASE_PATH ?? "";

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, "image.png"];

  return { segments, url: getImageUrl(segments, page.locale) };
}
