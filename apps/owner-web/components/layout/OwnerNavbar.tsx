import React from 'react';

export type DashboardTab = 'overview' | 'orders' | 'menu' | 'tables';

interface OwnerNavbarProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  pendingOrdersCount?: number;
}

export const OwnerNavbar: React.FC<OwnerNavbarProps> = ({
  activeTab,
  onTabChange,
  pendingOrdersCount = 0,
}) => {
  const tabs: { key: DashboardTab; label: string; badge?: number }[] = [
    { key: 'overview', label: 'OVERVIEW & KPIS' },
    { key: 'orders', label: 'LIVE ORDERS', badge: pendingOrdersCount },
    { key: 'menu', label: 'MENU & 86 STOCK' },
    { key: 'tables', label: 'TABLES & QR SECURITY' },
  ];

  return (
    <nav className="bg-white border-b border-neutral-200 px-6 py-2 flex gap-6 text-xs font-bold text-neutral-500 overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onTabChange(tab.key)}
            className={`py-2 border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${
              isActive
                ? 'border-[#E11D23] text-neutral-900'
                : 'border-transparent hover:text-neutral-900'
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                  isActive ? 'bg-[#E11D23] text-white' : 'bg-neutral-100 text-neutral-600'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
