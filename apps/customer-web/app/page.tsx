'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { dinerApi, TableOptionApiResponse } from '../lib/api';

export default function HomePage() {
  const [tables, setTables] = useState<TableOptionApiResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | 'TABLE' | 'ROOM'>('ALL');

  useEffect(() => {
    let active = true;
    dinerApi
      .getTables('wharf')
      .then((data) => {
          if (active && Array.isArray(data)) {
            setTables(data);
          }
        })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasRooms = tables.some((t) => t.type === 'ROOM');
  const filteredTables = tables.filter((t) =>
    filterType === 'ALL' ? true : t.type === filterType
  );

  return (
    <main className="min-h-screen max-w-md mx-auto p-6 flex flex-col justify-between">
      <div className="pt-6 text-center">
        {/* Logo Display */}
        <div className="inline-flex items-center tracking-tight mb-2">
          <span className="text-white bg-[#E11D23] font-black px-3 py-1 rounded-xl text-lg mr-2 shadow-sm">
            QR
          </span>
          <span className="text-3xl font-extrabold tracking-wider text-neutral-900">
            TAVOLO
          </span>
        </div>
        <p className="text-xs tracking-widest text-neutral-500 font-semibold uppercase mt-1">
          SCAN • ORDER • ENJOY
        </p>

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
                const href = t.qrDeepLinkUrl || `/r/wharf/t/${t.signedToken}`;
                return (
                  <Link
                    key={t.id}
                    href={href}
                    className="p-3 rounded-xl border border-neutral-200 bg-white hover:border-[#E11D23] hover:bg-red-50/30 transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-neutral-900 uppercase">
                          {isRoom ? `🏨 Room ${t.tableNumber}` : `🍽️ Table ${t.tableNumber}`}
                        </span>
                        <span className="text-neutral-400 text-xs">→</span>
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-1">
                        {isRoom
                          ? `Floor ${t.floorNumber || '1'}`
                          : `${t.sectionName} • ${t.capacity || 4} Seats`}
                      </p>
                    </div>

                    <div className="mt-2.5">
                      <span
                        className={`inline-block text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider ${isActiveSession
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                      >
                        {isActiveSession ? 'Active Tab' : 'Available'}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="text-center pb-6 pt-4 text-[11px] text-neutral-400 font-medium">
        Powered by QR Tavolo Platform • Sub-2s Order Dispatch
      </div>
    </main>
  );
}
