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
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-bottom-3 duration-200"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center gap-2 bg-[#181B22]/95 backdrop-blur-md border border-[#7C83FF]/50 rounded-full px-4 py-2.5 shadow-2xl text-white">
        <button
          type="button"
          onClick={onLookup}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          className="flex items-center gap-2 text-xs font-semibold hover:text-[#A5B4FC] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5 text-[#7C83FF]" />
          <span>Tra &quot;{shortened}&quot;</span>
        </button>

        <div className="w-[1px] h-4 bg-[#262A34]" aria-hidden="true" />

        <button
          type="button"
          onClick={onDismiss}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          aria-label="Đóng thanh tra từ"
          className="w-5 h-5 rounded-full hover:bg-[#262A34] text-[#94A3B8] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
