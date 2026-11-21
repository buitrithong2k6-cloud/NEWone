import { MobilePracticeTab } from '../types/lesson';

interface MobileTabSwitcherProps {
  activeTab: MobilePracticeTab;
  totalSegments: number;
  onChangeTab: (tab: MobilePracticeTab) => void;
}

export function MobileTabSwitcher({
  activeTab,
  totalSegments,
  onChangeTab,
}: MobileTabSwitcherProps) {
  return (
    <div className="shrink-0 bg-[#0F1115] px-3 py-2 border-b border-[#262A34]">
      <div
        role="tablist"
        aria-label="Chuyển đổi chế độ xem trên di động"
        className="grid grid-cols-2 gap-1 bg-[#181B22] border border-[#262A34] rounded-xl p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'practice'}
          onClick={() => onChangeTab('practice')}
          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            activeTab === 'practice'
              ? 'bg-[#6366F1] text-white'
              : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          Đang luyện
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'list'}
          onClick={() => onChangeTab('list')}
          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap font-mono tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6366F1] ${
            activeTab === 'list'
              ? 'bg-[#6366F1] text-white'
              : 'text-[#94A3B8] hover:text-white'
          }`}
        >
          <span className="font-sans">Danh sách</span> ({totalSegments})
        </button>
      </div>
    </div>
  );
}
