import React from 'react';

interface FloatingCartBarProps {
  tableNumber: string;
  spaceType?: 'TABLE' | 'ROOM';
  itemCount: number;
  totalAmount: number;
  onOpenCart: () => void;
}

export const FloatingCartBar: React.FC<FloatingCartBarProps> = ({
  tableNumber,
  spaceType = 'TABLE',
  itemCount,
  totalAmount,
  onOpenCart,
}) => {
  if (itemCount === 0) return null;

  const spaceLabel = spaceType === 'ROOM' ? `ROOM ${tableNumber}` : `TABLE ${tableNumber}`;

  return (
        <div className="fixed bottom-4 left-4 right-4 max-w-md mx-auto z-20">
          <div className="bg-neutral-900 text-white rounded p-3 shadow-xl flex items-center justify-between border border-neutral-800">

            {/* Left Stats */}
            <div className="flex items-center gap-2.5">
                <span className="bg-[#E11D23] text-white text-xs font-bold px-2 py-0.5 rounded min-w-[22px] text-center">
                  {itemCount}
                </span>
                <div>
                  <div className="text-[11px] text-neutral-400 font-normal uppercase tracking-wider">{spaceLabel} TAB</div>
                  <div className="text-sm font-bold text-white tracking-wide">₹{totalAmount.toFixed(2)}</div>
                </div>
            </div>

            {/* Right CTA */}
            <button
              type="button"
              onClick={onOpenCart}
              className="bg-[#E11D23] hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded transition-colors uppercase tracking-wider flex items-center gap-1.5 active:bg-red-800"
            >
              <span>VIEW TAB & ORDER</span>
              <span>→</span>
            </button>
          </div>
        </div>
        );
};
