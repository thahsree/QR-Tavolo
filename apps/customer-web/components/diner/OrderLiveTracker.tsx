import React from 'react';
import { OrderProgressStatus } from '../../types/menu';

interface OrderLiveTrackerProps {
  status: OrderProgressStatus;
  estimatedMinutes?: number;
}

export const OrderLiveTracker: React.FC<OrderLiveTrackerProps> = ({
  status,
  estimatedMinutes = 12,
}) => {
  const steps: { key: OrderProgressStatus; label: string }[] = [
    { key: 'PLACED', label: 'Placed' },
    { key: 'ACCEPTED', label: 'Accepted' },
    { key: 'COOKING', label: 'Cooking' },
    { key: 'READY', label: 'Ready' },
    { key: 'SERVED', label: 'Served' },
  ];

  const statusOrder: Record<OrderProgressStatus, number> = {
    PLACED: 0,
    ACCEPTED: 1,
    COOKING: 2,
    READY: 3,
    SERVED: 4,
  };

  const currentLevel = statusOrder[status];

  return (
    <div className="bg-white border border-neutral-200 p-4 rounded mb-4">
      <div className="flex justify-between items-center mb-3 pb-2 border-b border-neutral-100">
        <span className="text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
          LIVE ORDER STATUS
        </span>
        <span className="bg-neutral-100 text-neutral-800 text-[10px] font-bold px-2 py-0.5 rounded border border-neutral-300 uppercase tracking-wider">
          {status === 'COOKING' ? `COOKING (~${estimatedMinutes}M)` : status}
        </span>
      </div>

      <div className="flex items-center justify-between text-xs mt-3 relative">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentLevel;
          const isCurrent = idx === currentLevel;

          return (
            <React.Fragment key={step.key}>
              <div className="flex flex-col items-center z-10">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${
                    isCurrent
                      ? 'bg-[#E11D23] text-white ring-2 ring-red-200'
                      : isCompleted
                      ? 'bg-neutral-900 text-white'
                      : 'bg-neutral-200 text-neutral-500'
                  }`}
                >
                  {isCompleted ? '✓' : idx + 1}
                </div>
                <span
                  className={`text-[10px] mt-1.5 uppercase tracking-wider ${
                    isCurrent
                      ? 'text-[#E11D23] font-bold'
                      : isCompleted
                      ? 'text-neutral-900 font-bold'
                      : 'text-neutral-400 font-normal'
                  }`}
                >
                  {step.label}
                </span>
              </div>

              {idx < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-2 -mt-4 transition-colors ${
                    idx < currentLevel ? 'bg-neutral-900' : 'bg-neutral-200'
                  }`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
