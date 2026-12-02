import React from 'react';

interface ServiceActionsProps {
  spaceType?: 'TABLE' | 'ROOM';
  restaurantPhone?: string;
  onCallWaiter: () => void;
  onRequestBill: () => void;
}

export const ServiceActions: React.FC<ServiceActionsProps> = ({
  spaceType = 'TABLE',
  restaurantPhone = '',
  onCallWaiter,
  onRequestBill,
}) => {
  const cleanPhone = restaurantPhone.trim();
  const dialHref = cleanPhone ? `tel:${cleanPhone.replace(/[^\d+]/g, '')}` : undefined;

  if (spaceType === 'ROOM') {
    return (
      <div className="px-4 py-2 flex items-center justify-end gap-2 bg-white border-b border-neutral-200">
        {dialHref ? (
          <a
            href={dialHref}
            aria-label={`Call Restaurant at ${cleanPhone}`}
            className="px-3 py-1.5 bg-white border border-neutral-300 text-neutral-800 text-xs font-bold rounded hover:border-neutral-900 transition-colors uppercase tracking-wider flex items-center gap-1.5 active:bg-neutral-50"
          >
            <svg className="w-3.5 h-3.5 text-neutral-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            <span>Call Restaurant</span>
            <span className="text-[11px] font-semibold text-neutral-500 normal-case tracking-normal">
              ({cleanPhone})
            </span>
          </a>
        ) : (
          <div className="px-3 py-1.5 bg-neutral-50 border border-neutral-200 text-neutral-400 text-xs font-bold rounded uppercase tracking-wider flex items-center gap-1.5">
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            <span>Call Restaurant</span>
          </div>
        )}
      </div>
    );
  }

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
