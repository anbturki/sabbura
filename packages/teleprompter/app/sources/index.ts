import type { ManifestSource } from "../../src";
import { embeddedSource } from "./embedded";
import { serverSource } from "./server";

export const DATA_ELEMENT_ID = "tp-data";

/** A built page carries its manifest in #tp-data; the served page leaves it empty and asks the server. */
export const pickSource = (script?: string): ManifestSource => {
  const inline = document.getElementById(DATA_ELEMENT_ID)?.textContent?.trim() ?? "";
  if (inline.length === 0 || inline === "{}") return serverSource(script);
  return embeddedSource(JSON.parse(inline));
};
