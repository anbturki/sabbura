import { useEffect, useRef, useState } from "react";
import type { ManifestCard, TextDirection } from "../src";

const when = (iso: string | undefined) => (iso === undefined ? "original" : new Date(iso).toLocaleString());

/** Edits one card: a new wording is saved as a new version; any earlier version can be made the one to read again. */
export const LineEditor = ({
  card,
  dir,
  title,
  onSave,
  onUse,
  onClose,
}: {
  card: ManifestCard;
  dir: TextDirection;
  title: string;
  onSave: (text: string) => Promise<void>;
  onUse: (version: number) => Promise<void>;
  onClose: () => void;
}) => {
  const [draft, setDraft] = useState(card.text);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  };
  const unchanged = draft.trim() === card.text;
  const save = () => {
    if (!unchanged) void run(() => onSave(draft));
  };

  return (
    <div className="editor-backdrop" onClick={onClose}>
      <section className="editor" role="dialog" aria-label={`Edit ${title}`} onClick={(event) => event.stopPropagation()}>
        <header>
          <strong>{title}</strong>
          <span>/ short pause · // long pause</span>
        </header>
        <textarea
          ref={field}
          value={draft}
          dir={dir}
          rows={4}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) save();
          }}
        />
        {error && <p className="editor-error">{error}</p>}
        <div className="editor-actions">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={busy || unchanged} onClick={save}>
            Save as version {card.versions.length + 1}
          </button>
        </div>
        {card.versions.length > 1 && (
          <ol className="editor-versions">
            {card.versions.map((version, i) => (
              <li key={i} className={i === card.active ? "current" : undefined}>
                <div>
                  <small>
                    v{i + 1} · {when(version.createdAt)}
                  </small>
                  <p dir={dir}>{version.text}</p>
                </div>
                {i === card.active ? (
                  <span className="badge">reading</span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => void run(() => onUse(i))}>
                    Use this
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
};
