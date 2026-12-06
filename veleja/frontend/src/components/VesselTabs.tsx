export type VesselTabKey = 'sobre' | 'estrutura' | 'comodidades' | 'avaliacoes';

interface VesselTabsProps {
  activeTab: VesselTabKey;
  onChange: (tab: VesselTabKey) => void;
  reviewsCount: number;
}

const TABS: { key: VesselTabKey; label: string }[] = [
  { key: 'sobre', label: 'Sobre' },
  { key: 'estrutura', label: 'Estrutura' },
  { key: 'comodidades', label: 'Comodidades' },
  { key: 'avaliacoes', label: 'Avaliações' },
];

export function VesselTabs({ activeTab, onChange, reviewsCount }: VesselTabsProps) {
  return (
    <nav
      className="bg-[var(--color-surface)] border-b border-[var(--color-border)] sticky top-0 z-20"
      aria-label="Seções da embarcação"
    >
      <div className="max-w-xl mx-auto flex items-center justify-between gap-1 px-1.5 overflow-x-auto no-scrollbar">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onChange(tab.key)}
              className={`touch-target px-2 py-3 text-[13px] sm:text-sm font-semibold border-b-2 transition-colors text-center whitespace-nowrap ${
                isActive
                  ? 'border-[var(--color-forest)] text-[var(--color-forest)]'
                  : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {tab.key === 'avaliacoes' ? `${tab.label} (${reviewsCount})` : tab.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
