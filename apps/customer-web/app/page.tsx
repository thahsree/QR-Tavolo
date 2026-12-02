'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { dinerApi, TableOptionApiResponse } from '../lib/api';
import { TavoloLogo } from '../components/ui/TavoloLogo';

export default function HomePage() {
  const router = useRouter();
  const [tables, setTables] = useState<TableOptionApiResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [checkingTableId, setCheckingTableId] = useState<string | null>(null);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'ALL' | 'TABLE' | 'ROOM'>('ALL');

  const loadTables = useCallback(async () => {
    try {
      const data = await dinerApi.getTables('wharf');
      if (Array.isArray(data)) {
        setTables(data);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTables();
    const handleFocus = () => {
      loadTables();
    };
    window.addEventListener('focus', handleFocus);
    const interval = setInterval(loadTables, 10000);
    return () => {
      window.removeEventListener('focus', handleFocus);
      clearInterval(interval);
    };
  }, [loadTables]);

  const handleSelectTable = async (table: TableOptionApiResponse) => {
    if (table.status !== 'VACANT' || checkingTableId) return;
    setSelectionNotice(null);
    setCheckingTableId(table.id);

    try {
      // Re-check latest availability so a newly acquired table cannot be selected
      const latestTables = await dinerApi.getTables('wharf');
      if (Array.isArray(latestTables) && latestTables.length > 0) {
        setTables(latestTables);
        const latest = latestTables.find((item) => item.id === table.id);
        if (latest && latest.status !== 'VACANT') {
          const label = latest.type === 'ROOM' ? `Room ${latest.tableNumber}` : `Table ${latest.tableNumber}`;
          setSelectionNotice(`${label} is already occupied. Please select another vacant table or browse the menu.`);
          return;
        }
      }

      const href = table.qrDeepLinkUrl || `/r/wharf/t/${table.signedToken}`;
      router.push(href);
    } finally {
      setCheckingTableId(null);
    }
  };

  const hasRooms = tables.some((t) => t.type === 'ROOM');
  const filteredTables = tables.filter((t) =>
    filterType === 'ALL' ? true : t.type === filterType
  );

  return (
    <main className="min-h-screen max-w-md mx-auto p-6 flex flex-col justify-between">
      <div className="pt-6 text-center">
        {/* Official QR Tavolo Logo */}
        <div className="mb-1 flex justify-center">
          <TavoloLogo size="lg" />
        </div>

        <div className="mt-6 bg-white border border-neutral-200/80 rounded-2xl p-5 shadow-sm text-left">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-red-50 text-[#E11D23] rounded-xl flex items-center justify-center text-lg font-bold">
              🍽️
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                Choose Your Table or Room
              </h2>
              <p className="text-[11px] text-neutral-500">
                Select where you&apos;re seated to view the live menu &amp; order
              </p>
            </div>
          </div>

          {/* Filter Tabs */}
          {hasRooms && (
            <div className="flex gap-2 mb-4">
              {[
                { key: 'ALL', label: `All (${tables.length})` },
                {
                  key: 'TABLE',
                  label: `Tables (${tables.filter((t) => t.type !== 'ROOM').length})`,
                },
                {
                  key: 'ROOM',
                  label: `Rooms (${tables.filter((t) => t.type === 'ROOM').length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilterType(tab.key as any)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider border transition-colors ${filterType === tab.key
                      ? 'border-[#E11D23] bg-red-50 text-[#E11D23]'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-400'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {selectionNotice && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              {selectionNotice}
            </div>
          )}

          {isLoading ? (
            <div className="py-8 text-center text-xs text-neutral-400">
              Loading restaurant tables &amp; rooms...
            </div>
          ) : filteredTables.length === 0 ? (
            <div className="py-8 text-center text-xs text-neutral-500">
              No active tables or rooms available. Please ensure the API server is running.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-0.5">
              {filteredTables.map((t) => {
                const isRoom = t.type === 'ROOM';
                const isActiveSession = t.status !== 'VACANT';
                const isChecking = checkingTableId === t.id;
                const cardBody = (
                  <>
                    <div className="w-full">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-neutral-900 uppercase">
                          {isRoom ? `🏨 Room ${t.tableNumber}` : `🍽️ Table ${t.tableNumber}`}
                        </span>
                        <span className="text-neutral-400 text-xs">
                          {isActiveSession ? '🔒' : isChecking ? '...' : '→'}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-1">
                        {isRoom
                          ? `Floor ${t.floorNumber || '1'}`
                          : `${t.sectionName} • ${t.capacity || 4} Seats`}
                      </p>
                    </div>

                    <div className="mt-2.5">
                      <span
                        className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${
                          isActiveSession
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isActiveSession ? 'Occupied' : 'Available'}
                      </span>
                    </div>
                  </>
                );

                if (isActiveSession) {
                  return (
                    <div
                      key={t.id}
                      aria-disabled="true"
                      title="This table is currently occupied"
                      className="p-3 rounded-xl border border-neutral-200 bg-neutral-100 opacity-60 cursor-not-allowed flex flex-col justify-between select-none text-left"
                    >
                      {cardBody}
                    </div>
                  );
                }

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTable(t)}
                    disabled={checkingTableId !== null}
                    className="p-3 rounded-xl border border-neutral-200 bg-white hover:border-[#E11D23] hover:bg-red-50/30 transition-all flex flex-col justify-between text-left disabled:opacity-70"
                  >
                    {cardBody}
                  </button>
                );
              })}
            </div>
          )}

          {/* Skip table selection: Browse Menu (view-only) */}
          <div className="mt-4 pt-4 border-t border-neutral-100">
            <Link
              href="/r/wharf/menu"
              className="w-full py-2.5 px-4 rounded-xl border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 hover:border-neutral-900 text-neutral-900 font-bold text-xs uppercase tracking-wider flex items-center justify-between transition-colors"
            >
              <span>📖 Browse Menu (View Only)</span>
              <span className="text-neutral-500">→</span>
            </Link>
            <p className="text-[11px] text-neutral-400 mt-1.5 text-center">
              Skip table selection to preview dishes. Select a vacant table to order.
            </p>
          </div>
        </div>
      </div>

      <div className="text-center pb-6 pt-4 text-[11px] text-neutral-400 font-medium">
        Powered by QR Tavolo Platform • Sub-2s Order Dispatch
      </div>
    </main>
  );
}
