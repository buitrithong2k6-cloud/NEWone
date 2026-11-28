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
      <div className="flex items-center gap-2 bg-surface text-ink border border-hairline rounded-full px-4 py-2.5 shadow-2xl">
        <button
          type="button"
          onClick={onLookup}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          className="flex items-center gap-2 text-xs font-semibold text-ink hover:text-accent transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-accent" />
          <span>Tra &quot;{shortened}&quot;</span>
        </button>

        <div className="w-[1px] h-4 bg-border-hairline" aria-hidden="true" />

        <button
          type="button"
          onClick={onDismiss}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          aria-label="Đóng thanh tra từ"
          className="w-5 h-5 rounded-full hover:bg-surface-inset text-ink-subtle hover:text-ink flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
