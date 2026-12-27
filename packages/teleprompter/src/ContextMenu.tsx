import { useEffect } from "react";

export type MenuItem = { label: string; run: () => void };

const WIDTH = 200;
const ROW = 36;

/** A right-click menu at the pointer; any outside click, key press, scroll or blur closes it. */
export const ContextMenu = ({ x, y, items, onClose }: { x: number; y: number; items: MenuItem[]; onClose: () => void }) => {
  useEffect(() => {
    const close = () => onClose();
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    document.addEventListener("scroll", close, true);
    window.addEventListener("blur", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
      document.removeEventListener("scroll", close, true);
      window.removeEventListener("blur", close);
    };
  }, [onClose]);

  const left = Math.max(8, Math.min(x, window.innerWidth - WIDTH - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - items.length * ROW - 16));
  return (
    <div className="tp-menu" role="menu" style={{ left, top, width: WIDTH }} onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.preventDefault()}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};
