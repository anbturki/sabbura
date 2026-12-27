import teleprompter from "../../teleprompter/package.json";
import engine from "../package.json";

/** The published names come from each package.json, so a new name is written in one place. */
export const ENGINE_PACKAGE = engine.name;
export const ENGINE_VERSION = engine.version;
export const TELEPROMPTER_PACKAGE = teleprompter.name;
export const TELEPROMPTER_VERSION = teleprompter.version;
export const REMOTION_VERSION = engine.peerDependencies.remotion;
export const REACT_VERSION = engine.devDependencies["react-dom"];
export const REACT_TYPES_VERSION = engine.devDependencies["@types/react"];
export const TYPESCRIPT_VERSION = engine.devDependencies.typescript;
