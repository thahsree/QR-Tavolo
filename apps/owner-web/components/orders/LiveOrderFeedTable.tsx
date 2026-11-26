import React from 'react';

export interface FeedOrder {
  id: string;
  orderNumber: string;
  tableNumber: string;
  amountPaise: number;
  paymentMethod: string;
  paymentStatus: string;
  status: 'PLACED' | 'ACCEPTED' | 'COOKING' | 'READY' | 'SERVED';
}

interface LiveOrderFeedTableProps {
  orders: FeedOrder[];
  isConnected?: boolean;
}

export const LiveOrderFeedTable: React.FC<LiveOrderFeedTableProps> = ({
  orders,
  isConnected = true,
}) => {
  const getStatusBadge = (status: FeedOrder['status']) => {
    switch (status) {
      case 'COOKING':
        return (
            <span className="bg-amber-50 text-amber-800 font-bold text-[10px] px-2 py-0.5 rounded border border-amber-200 uppercase tracking-wider">
              Cooking
            </span>
            );
            case 'READY':
            return (
              <span className="bg-emerald-50 text-emerald-800 font-bold text-[10px] px-2 py-0.5 rounded border border-emerald-200 uppercase tracking-wider">
                Ready
              </span>
              );
              case 'SERVED':
              return (
                <span className="bg-neutral-100 text-neutral-700 font-bold text-[10px] px-2 py-0.5 rounded border border-neutral-200 uppercase tracking-wider">
                  Served
                </span>
                );
                default:
                return (
                  <span className="bg-red-50 text-[#E11D23] font-bold text-[10px] px-2 py-0.5 rounded border border-red-200 uppercase tracking-wider">
                    {status}
                  </span>
                  );
    }
  };

                  return (
                      <div className="bg-white border border-neutral-200 rounded p-4">
                        <div className="flex justify-between items-center mb-4 pb-2 border-b border-neutral-100">
                          <div>
                              <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                                LIVE TABLE ORDERS FEED
                              </h3>
                              <p className="text-[11px] text-neutral-500 font-normal">Real-time WebSocket event bus</p>
                          </div>

        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'
            }`}
          />
          <span className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">
            {isConnected ? 'Socket Connected' : 'Offline'}
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-neutral-200 text-neutral-500 font-bold uppercase tracking-wider">
              <th className="pb-2.5">Order ID</th>
              <th className="pb-2.5">Table</th>
              <th className="pb-2.5">Amount</th>
              <th className="pb-2.5">Payment</th>
              <th className="pb-2.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {orders.map((ord) => (
              <tr key={ord.id} className="hover:bg-neutral-50/80 transition-colors">
                <td className="py-2.5 font-bold text-neutral-900">{ord.orderNumber}</td>
                <td className="py-2.5 font-bold text-neutral-900">{ord.tableNumber}</td>
                <td className="py-2.5 font-bold text-neutral-900">
                  ₹{(ord.amountPaise / 100).toFixed(2)}
                </td>
                <td className="py-2.5 text-neutral-600 font-normal">
                  {ord.paymentMethod} •{' '}
                  <span
                    className={
                      ord.paymentStatus === 'SUCCESS' ? 'text-emerald-700 font-bold' : 'text-neutral-500'
                    }
                  >
                    {ord.paymentStatus}
                  </span>
                </td>
                <td className="py-2.5 text-right">{getStatusBadge(ord.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
