import { Search, X } from 'lucide-react';
import { createPortal } from 'react-dom';

interface SelectionLookupPillProps {
  selectedText: string;
  onLookup: () => void;
  onDismiss: () => void;
}

export function SelectionLookupPill({
  selectedText,
  onLookup,
  onDismiss,
}: SelectionLookupPillProps) {
  const shortened =
    selectedText.length > 28 ? selectedText.slice(0, 26) + '…' : selectedText;

  return createPortal(
    <div
      data-no-lookup="true"
      className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[950] animate-in fade-in slide-in-from-bottom-3 duration-200 select-none"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-1.5 bg-surface text-ink border border-border-hairline rounded-2xl px-2 py-1 shadow-[var(--es-shadow-float)]">
        <button
          type="button"
          onClick={onLookup}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          className="es-pressable min-h-[40px] px-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-ink hover:text-accent hover:bg-surface-inset/70 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <Search className="w-3.5 h-3.5 text-accent" />
          <span>Tra &quot;{shortened}&quot;</span>
        </button>

        <div className="w-[1px] h-5 bg-border-hairline" aria-hidden="true" />

        <button
          type="button"
          onClick={onDismiss}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          aria-label="Đóng thanh tra từ"
          className="es-pressable min-h-[40px] min-w-[40px] w-10 h-10 rounded-xl hover:bg-surface-inset/70 text-ink-subtle hover:text-ink flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
