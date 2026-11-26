import React from 'react';

interface ServiceActionsProps {
  onCallWaiter: () => void;
  onRequestBill: () => void;
}

export const ServiceActions: React.FC<ServiceActionsProps> = ({
  onCallWaiter,
  onRequestBill,
}) => {
  return (
      <div className="px-4 py-2 flex items-center justify-end gap-2 bg-white border-b border-neutral-200">
        <button
          onClick={onCallWaiter}
          type="button"
          className="px-3 py-1.5 bg-white border border-neutral-300 text-neutral-800 text-xs font-bold rounded hover:border-neutral-900 transition-colors uppercase tracking-wider flex items-center gap-1.5 active:bg-neutral-50"
        >
          <svg className="w-3.5 h-3.5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
          </svg>
          <span>Call Waiter</span>
        </button>

        <button
          onClick={onRequestBill}
          type="button"
          className="px-3 py-1.5 bg-white border border-neutral-300 text-neutral-800 text-xs font-bold rounded hover:border-neutral-900 transition-colors uppercase tracking-wider flex items-center gap-1.5 active:bg-neutral-50"
        >
          <svg className="w-3.5 h-3.5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span>Request Bill</span>
        </button>
      </div>
      );
};
