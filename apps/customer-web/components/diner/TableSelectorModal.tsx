import React, { useState } from 'react';
import { TableOptionApiResponse } from '../../lib/api';

interface TableSelectorModalProps {
  isOpen: boolean;
  tables: TableOptionApiResponse[];
  currentTableNumber: string;
  isBrowseOnly?: boolean;
  onClose: () => void;
  onSelectTable: (table: TableOptionApiResponse) => void;
}

export const TableSelectorModal: React.FC<TableSelectorModalProps> = ({
  isOpen,
  tables,
  currentTableNumber,
  isBrowseOnly = false,
  onClose,
  onSelectTable,
}) => {
  const [filterType, setFilterType] = useState<'ALL' | 'TABLE' | 'ROOM'>('ALL');

  if (!isOpen) return null;

  const hasRooms = tables.some((t) => t.type === 'ROOM');
  const filtered = tables.filter((t) =>
    filterType === 'ALL' ? true : t.type === filterType
  );

  return (
    <div className="fixed inset-0 bg-neutral-900/60 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-2xl sm:rounded-xl max-w-md w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-neutral-900 uppercase tracking-wider">
              CHOOSE YOUR TABLE OR ROOM
            </h3>
            <p className="text-[11px] text-neutral-500">
              {isBrowseOnly
                ? 'Select an available table or room to start ordering'
                : 'Select where you are seated so your order reaches you directly'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-900 font-bold text-xs uppercase px-2 py-1"
          >
            ✕ Close
          </button>
        </div>

        {/* Type Filter Chips */}
        {hasRooms && (
          <div className="px-4 py-2.5 border-b border-neutral-100 flex gap-2 bg-neutral-50">
            {[
              { key: 'ALL', label: `All (${tables.length})` },
              {
                key: 'TABLE',
                label: `🍽️ Tables (${tables.filter((t) => t.type !== 'ROOM').length})`,
              },
              {
                key: 'ROOM',
                label: `🏨 Rooms (${tables.filter((t) => t.type === 'ROOM').length})`,
              },
            ].map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilterType(chip.key as any)}
                className={`px-3 py-1 rounded text-[11px] font-bold uppercase tracking-wider border transition-colors ${
                  filterType === chip.key
                    ? 'border-[#E11D23] bg-red-50 text-[#E11D23]'
                    : 'border-neutral-200 bg-white text-neutral-600'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 gap-2.5">
          {filtered.map((t) => {
            const isRoom = t.type === 'ROOM';
            const isSelected = Boolean(currentTableNumber) && t.tableNumber === currentTableNumber;
            const isOccupied = t.status !== 'VACANT';
            const isBlocked = isOccupied && !isSelected;
            return (
              <button
                key={t.id}
                type="button"
                disabled={isBlocked}
                onClick={() => {
                  if (isBlocked) return;
                  if (isSelected) {
                    onClose();
                    return;
                  }
                  onSelectTable(t);
                }}
                className={`text-left p-3 rounded-lg border transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-[#E11D23] bg-red-50/70 ring-1 ring-[#E11D23]'
                    : isBlocked
                      ? 'border-neutral-200 bg-neutral-100 opacity-60 cursor-not-allowed'
                      : 'border-neutral-200 bg-white hover:border-neutral-900'
                }`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="font-bold text-xs text-neutral-900 uppercase">
                    {isRoom ? `🏨 Room ${t.tableNumber}` : `🍽️ Table ${t.tableNumber}`}
                  </span>
                  {isSelected ? (
                    <span className="text-[10px] font-bold text-[#E11D23]">✓</span>
                  ) : isBlocked ? (
                    <span className="text-[10px] text-neutral-400">🔒</span>
                  ) : null}
                </div>

                <div className="text-[11px] text-neutral-500 mt-1">
                  {isRoom
                    ? `Floor ${t.floorNumber || '1'}`
                    : `${t.sectionName} • ${t.capacity || 4} Seats`}
                </div>

                <div className="mt-2">
                  <span
                    className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                      isSelected
                        ? 'bg-red-50 text-[#E11D23] border border-red-200'
                        : isOccupied
                          ? 'bg-amber-50 text-amber-700 border border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {isSelected
                      ? 'Your Table'
                      : isOccupied
                        ? 'Occupied'
                        : 'Available'}
                  </span>
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-2 py-8 text-center text-xs text-neutral-400">
              No tables or rooms available.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
