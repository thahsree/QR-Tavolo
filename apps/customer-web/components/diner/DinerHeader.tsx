import React from 'react';

interface DinerHeaderProps {
  tableNumber: string;
  spaceType?: 'TABLE' | 'ROOM';
  restaurantName: string;
  sectionName?: string;
  browseOnly?: boolean;
  onChangeTable?: () => void;
}

export const DinerHeader: React.FC<DinerHeaderProps> = ({
  tableNumber,
  spaceType = 'TABLE',
  restaurantName,
  sectionName = 'Main Dining',
  browseOnly = false,
  onChangeTable,
}) => {
  const displayName = restaurantName || 'QR Tavolo';
  const hasAssignedTable = !browseOnly && Boolean(tableNumber);
  const spaceLabel = hasAssignedTable
    ? spaceType === 'ROOM'
      ? `ROOM ${tableNumber}`
      : `TABLE ${tableNumber}`
    : 'SELECT TABLE';

  return (
    <header className="sticky top-0 z-20 bg-white border-b border-neutral-200 shadow-xs">
      <div className="px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded bg-neutral-900 text-white flex items-center justify-center text-xs font-black tracking-wider select-none shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-sm text-neutral-900 tracking-wide leading-tight uppercase truncate">
              {displayName}
            </h1>
            <p className="text-[11px] text-neutral-500 font-normal truncate">
              {hasAssignedTable ? `${sectionName} • Self-Service Menu` : 'Browse Menu • View Only'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onChangeTable}
          title={hasAssignedTable ? 'Change your table or room' : 'Select an available table or room'}
          className="inline-flex items-center gap-1.5 bg-neutral-50 hover:bg-neutral-100 hover:border-neutral-400 px-2.5 py-1.5 rounded border border-neutral-200 text-xs font-bold text-neutral-800 transition-colors shrink-0"
        >
          <span
            className={`w-2 h-2 rounded-full ${hasAssignedTable ? 'bg-emerald-600' : 'bg-amber-500'}`}
          />
          <span>{spaceLabel}</span>
          {onChangeTable && <span className="text-[10px] text-neutral-500">▾</span>}
        </button>
      </div>
    </header>
  );
};
