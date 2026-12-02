import React from 'react';
import { MenuItem, isItemCustomizable } from '../../types/menu';
import { DietaryBadge } from '../ui/DietaryBadge';

interface MenuItemCardProps {
  item: MenuItem;
  cartQuantity?: number;
  canOrder?: boolean;
  onIncrement: (item: MenuItem) => void;
  onDecrement: (item: MenuItem) => void;
}

export const MenuItemCard: React.FC<MenuItemCardProps> = ({
  item,
  cartQuantity = 0,
  canOrder = true,
  onIncrement,
  onDecrement,
}) => {
  const customizable = isItemCustomizable(item);

  return (
    <div
      className={`bg-white border rounded p-3 mb-2.5 flex justify-between gap-3 shadow-xs transition-colors ${
        item.isAvailable
          ? 'border-neutral-200 hover:border-neutral-300'
          : 'border-neutral-200 opacity-50 bg-neutral-50'
      }`}
    >
      {/* Content Side */}
      <div className="flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-1.5 mb-1">
            <DietaryBadge isVeg={item.isVeg} />
            {item.bestseller && (
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#E11D23] bg-red-50 px-1.5 py-0.5 rounded border border-red-200">
                Bestseller
              </span>
            )}
            {item.chefPick && (
              <span className="text-[9px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                Chef Pick
              </span>
            )}
            {!item.isAvailable && (
              <span className="text-[9px] font-bold uppercase tracking-wider text-neutral-600 bg-neutral-200 px-1.5 py-0.5 rounded">
                Sold Out (86)
              </span>
            )}
          </div>

          <h3 className="text-sm font-bold text-neutral-900 leading-snug">{item.name}</h3>
          <p className="text-xs text-neutral-500 mt-1 line-clamp-2 leading-relaxed font-normal">
            {item.description}
          </p>
        </div>

        <div className="mt-2 text-sm font-bold text-neutral-900 tracking-wide">
          ₹{item.basePrice}
        </div>
      </div>

      {/* Visual & Action Side */}
      <div className="w-20 flex flex-col items-center justify-between shrink-0">
        <div className="w-20 h-16 bg-neutral-100 rounded border border-neutral-200 flex items-center justify-center text-neutral-400">
          <svg className="w-6 h-6 text-neutral-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
        </div>

        {!item.isAvailable ? (
          <span className="w-full mt-2 py-1 text-center text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
            86&apos;D
          </span>
        ) : canOrder ? (
          <div className="w-full mt-2 flex flex-col items-center">
            {cartQuantity > 0 ? (
              <div className="w-full h-[26px] rounded bg-[#E11D23] text-white flex items-center justify-between overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() => onDecrement(item)}
                  aria-label={`Decrease ${item.name} quantity`}
                  className="w-6 h-full flex items-center justify-center font-bold text-sm hover:bg-red-700 active:bg-red-800 transition-colors"
                >
                  −
                </button>
                <span className="text-xs font-extrabold tabular-nums select-none">
                  {cartQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => onIncrement(item)}
                  aria-label={`Increase ${item.name} quantity`}
                  className="w-6 h-full flex items-center justify-center font-bold text-sm hover:bg-red-700 active:bg-red-800 transition-colors"
                >
                  +
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onIncrement(item)}
                className="w-full h-[26px] px-2 text-center text-xs font-bold rounded border border-[#E11D23] text-[#E11D23] hover:bg-[#E11D23] hover:text-white transition-colors uppercase tracking-wider"
              >
                + ADD
              </button>
            )}
            {customizable && (
              <span className="text-[9px] text-neutral-400 font-medium mt-0.5 leading-none">
                Customisable
              </span>
            )}
          </div>
        ) : (
          <span className="w-full mt-2 py-1 px-1 text-center text-[10px] font-semibold text-neutral-400 border border-dashed border-neutral-200 rounded uppercase tracking-wider">
            View Only
          </span>
        )}
      </div>
    </div>
  );
};
