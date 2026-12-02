import React from 'react';
import { CartItem, MenuItem } from '../../types/menu';

interface RepeatOrCustomizeModalProps {
  item: MenuItem | null;
  lastCartEntry: CartItem | null;
  onClose: () => void;
  onRepeatLast: () => void;
  onChooseNew: () => void;
}

/**
 * Standard Swiggy/Zomato prompt shown when incrementing an already-added customizable item:
 * lets diners repeat their last selection in 1 tap or add a different portion/spice variant.
 */
export const RepeatOrCustomizeModal: React.FC<RepeatOrCustomizeModalProps> = ({
  item,
  lastCartEntry,
  onClose,
  onRepeatLast,
  onChooseNew,
}) => {
  if (!item || !lastCartEntry) return null;

  const summaryParts = [
    lastCartEntry.portion,
    lastCartEntry.spiceLevel ? `${lastCartEntry.spiceLevel} Spice` : null,
    lastCartEntry.kitchenNote ? `Note: ${lastCartEntry.kitchenNote}` : null,
  ].filter(Boolean);

  return (
    <div className="fixed inset-0 bg-neutral-900/60 z-50 flex flex-col justify-end">
      <div className="bg-white rounded-t-2xl p-4 border-t border-neutral-200 max-w-md mx-auto w-full shadow-2xl space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              Repeat Previous Customization?
            </p>
            <h3 className="font-bold text-sm text-neutral-900 mt-0.5">{item.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-neutral-400 hover:text-neutral-900 font-bold text-sm px-1.5 py-0.5"
          >
            ✕
          </button>
        </div>

        <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-neutral-800 truncate">
              {summaryParts.join(' • ')}
            </p>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Currently in tab: {lastCartEntry.quantity}
            </p>
          </div>
          <span className="text-xs font-bold text-neutral-900 shrink-0">
            ₹{lastCartEntry.price.toFixed(0)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onChooseNew}
            className="py-2.5 px-3 rounded border border-neutral-300 bg-white hover:border-neutral-900 text-neutral-900 text-xs font-bold uppercase tracking-wider transition-colors"
          >
            + I&apos;ll Choose
          </button>
          <button
            type="button"
            onClick={onRepeatLast}
            className="py-2.5 px-3 rounded bg-[#E11D23] hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider transition-colors active:bg-red-800"
          >
            Repeat Last (+1)
          </button>
        </div>
      </div>
    </div>
  );
};
