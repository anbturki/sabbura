import type { ScriptInfo } from "../src";

/** Every script in the folder the server was given, newest edit first; a script opens as ?script=<slug>. */
export const ScriptList = ({ scripts }: { scripts: ScriptInfo[] }) => (
  <main className="scripts">
    <h1>Scripts</h1>
    {scripts.length === 0 && <p className="status">No scripts in this folder yet.</p>}
    <ul>
      {scripts.map((script) => (
        <li key={script.slug}>
          <a href={`?script=${encodeURIComponent(script.slug)}`}>
            <strong>{script.title}</strong>
            <span>
              {script.slug} · {script.cards} cards{script.open > 0 ? ` · ${script.open} open comments` : ""} · {script.updatedAt.slice(0, 10)}
            </span>
          </a>
        </li>
      ))}
    </ul>
  </main>
);
