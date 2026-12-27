import { useEffect, useRef, useState } from "react";
import type { TextDirection } from "../src";

/** Writes, changes, resolves or deletes the comment on a run of selected words. */
export const NoteEditor = ({
  quote,
  initial,
  saved,
  resolved,
  dir,
  onSave,
  onRemove,
  onResolve,
  onClose,
}: {
  quote: string;
  initial: string;
  saved: boolean;
  resolved: boolean;
  dir: TextDirection;
  onSave: (text: string) => Promise<void>;
  onRemove: () => Promise<void>;
  onResolve: () => Promise<void>;
  onClose: () => void;
}) => {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => field.current?.focus(), []);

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
  const canSave = saved ? draft.trim() !== initial : draft.trim() !== "";
  const save = () => {
    if (canSave) void run(() => onSave(draft));
  };

  return (
    <div className="editor-backdrop" onClick={onClose}>
      <section className="editor" role="dialog" aria-label="Comment" onClick={(event) => event.stopPropagation()}>
        <header>
          <strong>{saved ? "Comment" : "New comment"}</strong>
          <span dir="auto">on "{quote}"</span>
        </header>
        <textarea
          ref={field}
          value={draft}
          dir={dir}
          rows={3}
          placeholder="What should you remember when you read this?"
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onClose();
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) save();
          }}
        />
        {error && <p className="editor-error">{error}</p>}
        <div className="editor-actions">
          {saved && (
            <button type="button" className="remove" disabled={busy} onClick={() => void run(onRemove)}>
              Delete
            </button>
          )}
          {saved && (
            <button type="button" disabled={busy} onClick={() => void run(onResolve)}>
              {resolved ? "Reopen" : "Resolve"}
            </button>
          )}
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={busy || !canSave} onClick={save}>
            Save
          </button>
        </div>
      </section>
    </div>
  );
};
