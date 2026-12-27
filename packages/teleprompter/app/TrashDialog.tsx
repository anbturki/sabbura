import type { ManifestCard } from "../src";

export type DeletedCard = { card: ManifestCard; at: number };

/** The cards that were deleted, each restorable in its old place or removable for good. */
export const TrashDialog = ({
  deleted,
  dir,
  onRestore,
  onPurge,
  onClose,
}: {
  deleted: DeletedCard[];
  dir: "rtl" | "ltr";
  onRestore: (at: number) => void;
  onPurge: (at: number) => void;
  onClose: () => void;
}) => (
  <div className="editor-backdrop" onClick={onClose}>
    <section className="editor" role="dialog" aria-label="Deleted cards" onClick={(event) => event.stopPropagation()}>
      <header>
        <strong>Deleted cards ({deleted.length})</strong>
        <span>restored in their old place</span>
      </header>
      {deleted.length === 0 && <p>No deleted cards.</p>}
      <ol className="editor-versions">
        {deleted.map(({ card, at }) => (
          <li key={at}>
            <div>
              <small>
                {card.label ?? `scene ${card.scene}`} · deleted {card.deletedAt ? new Date(card.deletedAt).toLocaleString() : ""}
              </small>
              <p dir={dir}>{card.text}</p>
            </div>
            <button type="button" onClick={() => onRestore(at)}>
              Restore
            </button>
            <button type="button" onClick={() => onPurge(at)}>
              Delete forever
            </button>
          </li>
        ))}
      </ol>
      <div className="editor-actions">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </section>
  </div>
);
