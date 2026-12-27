import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Manifest } from "../src";
import { Prompter } from "./Prompter";
import { ScriptList } from "./ScriptList";
import { pickSource } from "./sources";
import { listScripts, type ScriptList as Scripts } from "./sources/server";

const script = new URLSearchParams(location.search).get("script") ?? undefined;
const source = pickSource(script);

const App = () => {
  const [manifest, setManifest] = useState<Manifest>();
  const [choices, setChoices] = useState<Scripts>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    const open = () =>
      source.load().then((loaded) => {
        document.title = `${loaded.title} - Teleprompter`;
        setManifest(loaded);
      });
    const start = async () => {
      if (source.kind === "embedded" || script !== undefined) return open();
      const list = await listScripts();
      if (list.fixed || list.scripts.length === 1) return open();
      setChoices(list);
    };
    start().catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)));
  }, []);
  if (error) return <p className="status">{error}</p>;
  if (choices) return <ScriptList scripts={choices.scripts} />;
  if (!manifest) return <p className="status">Loading the script…</p>;
  return <Prompter initial={manifest} source={source} script={script} backHref={script === undefined ? undefined : location.pathname} />;
};

const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
