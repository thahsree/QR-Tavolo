import React from 'react';
import { MenuItem } from '../../types/menu';
import { DietaryBadge } from '../ui/DietaryBadge';

interface MenuItemCardProps {
  item: MenuItem;
  onAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
}

export const MenuItemCard: React.FC<MenuItemCardProps> = ({
  item,
  onAdd,
  onCustomize,
}) => {
  const isCustomizable = item.category === 'Starters' || item.category === 'Mains';

  const handleClick = () => {
    if (!item.isAvailable) return;
    if (isCustomizable) {
      onCustomize(item);
    } else {
      onAdd(item);
    }
  };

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
      <div className="w-20 flex flex-col items-center justify-between">
        <div className="w-20 h-16 bg-neutral-100 rounded border border-neutral-200 flex items-center justify-center text-neutral-400">
          <svg className="w-6 h-6 text-neutral-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
          </svg>
        </div>

        {item.isAvailable ? (
          <button
            type="button"
            onClick={handleClick}
            className="w-full mt-2 py-1 px-2 text-center text-xs font-bold rounded border border-[#E11D23] text-[#E11D23] hover:bg-[#E11D23] hover:text-white transition-colors uppercase tracking-wider"
          >
            + ADD
          </button>
        ) : (
          <span className="w-full mt-2 py-1 text-center text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
            86'D
          </span>
        )}
      </div>
    </div>
  );
};
