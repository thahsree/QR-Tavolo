import React, { useState } from 'react';
import { PlacedOrder } from '../../types/menu';
import { OrderLiveTracker } from './OrderLiveTracker';

interface ActiveOrdersCardProps {
  orders: PlacedOrder[];
  onOpenTab: () => void;
}

const STATUS_BADGE_STYLES: Record<string, string> = {
  PLACED: 'bg-red-50 text-[#E11D23] border-red-200',
  ACCEPTED: 'bg-amber-50 text-amber-800 border-amber-200',
  COOKING: 'bg-orange-50 text-orange-800 border-orange-200',
  PREPARING: 'bg-orange-50 text-orange-800 border-orange-200',
  READY: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  SERVED: 'bg-neutral-100 text-neutral-700 border-neutral-300',
  CANCELLED: 'bg-neutral-100 text-neutral-500 border-neutral-200',
  REJECTED: 'bg-neutral-100 text-neutral-500 border-neutral-200',
};

/**
 * Displays submitted kitchen orders and their live statuses directly on the menu
 * screen so diners can track active orders while selecting items for another round.
 */
export const ActiveOrdersCard: React.FC<ActiveOrdersCardProps> = ({
  orders,
  onOpenTab,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  if (orders.length === 0) return null;

  const activeOrder =
    orders.find(
      (o) => o.rawStatus !== 'CANCELLED' && o.rawStatus !== 'REJECTED'
    ) || orders[0];
  const runningTabTotal = orders.reduce(
    (sum, o) =>
      o.rawStatus !== 'CANCELLED' && o.rawStatus !== 'REJECTED'
        ? sum + o.total
        : sum,
    0
  );

  return (
    <section className="mx-4 mt-3 rounded-lg border border-neutral-200 bg-neutral-50/80 shadow-xs overflow-hidden">
      {/* Card Header */}
      <div className="px-3.5 py-2.5 bg-white border-b border-neutral-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="flex items-center gap-2 min-w-0 text-left"
        >
          <span className="w-2 h-2 rounded-full bg-[#E11D23] animate-pulse shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-1.5">
              <span>YOUR ORDERS ({orders.length})</span>
              <span className="text-[10px] text-neutral-400">
                {isExpanded ? '▴' : '▾'}
              </span>
            </div>
            <p className="text-[11px] text-neutral-500 truncate">
              Tab Total: ₹{runningTabTotal.toFixed(2)} • Latest: {activeOrder.status}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenTab}
          className="px-2.5 py-1.5 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[10px] font-bold uppercase tracking-wider shrink-0 transition-colors"
        >
          Tab / Pay
        </button>
      </div>

      {/* Expanded Order Progress + Per-Order Breakdown */}
      {isExpanded && (
        <div className="p-3 space-y-2.5">
          {activeOrder.rawStatus !== 'CANCELLED' &&
            activeOrder.rawStatus !== 'REJECTED' && (
              <OrderLiveTracker
                status={activeOrder.status}
                title={
                  orders.length > 1 ? 'LATEST ORDER PROGRESS' : 'ORDER STATUS'
                }
                compact
              />
            )}

          <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
            {orders.map((order, idx) => {
              const displayStatus =
                order.rawStatus === 'PREPARING'
                  ? 'COOKING'
                  : order.rawStatus.toUpperCase();
              const badgeStyle =
                STATUS_BADGE_STYLES[displayStatus] ||
                'bg-neutral-100 text-neutral-700 border-neutral-200';
              const orderNumber = orders.length - idx;

              return (
                <div
                  key={order.id}
                  className="bg-white border border-neutral-200 rounded p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-bold text-[11px] text-neutral-900 uppercase tracking-wider">
                      Order #{orderNumber}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-neutral-700">
                        ₹{order.total.toFixed(0)}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${badgeStyle}`}
                      >
                        {displayStatus}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-0.5 text-[11px] text-neutral-600">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          <span className="font-semibold text-neutral-800">
                            {item.quantity}x
                          </span>{' '}
                          {item.name}
                          {item.specialNotes ? (
                            <span className="text-neutral-400">
                              {' '}
                              ({item.specialNotes})
                            </span>
                          ) : null}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[10px] text-neutral-500 text-center">
            Need anything else? Select dishes below to send a new order.
          </p>
        </div>
      )}
    </section>
  );
};
