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
    <div className="shrink-0 bg-canvas px-3 py-2 [@media(max-height:500px)]:py-1 border-b border-border-hairline select-none">
      <div
        role="tablist"
        aria-label="Chuyển đổi chế độ xem trên di động"
        className="grid grid-cols-2 gap-1 bg-surface border border-border-hairline rounded-2xl p-1 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'practice'}
          onClick={() => onChangeTab('practice')}
          className={`min-h-[40px] [@media(max-height:500px)]:min-h-[34px] px-3 py-1.5 [@media(max-height:500px)]:py-1 rounded-xl text-xs font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            activeTab === 'practice'
              ? 'bg-cta text-cta-fg shadow-sm'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          Đang luyện
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'list'}
          onClick={() => onChangeTab('list')}
          className={`min-h-[40px] [@media(max-height:500px)]:min-h-[34px] px-3 py-1.5 [@media(max-height:500px)]:py-1 rounded-xl text-xs font-semibold transition-all duration-150 whitespace-nowrap font-mono tabular-nums cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            activeTab === 'list'
              ? 'bg-cta text-cta-fg shadow-sm'
              : 'text-ink-muted hover:text-ink'
          }`}
        >
          <span className="font-sans">Danh sách</span> ({totalSegments})
        </button>
      </div>
    </div>
  );
}
