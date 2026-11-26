import React from 'react';

export interface StockItem {
  id: string;
  name: string;
  category: string;
  isAvailable: boolean;
  price?: number;
  isVeg?: boolean;
}

interface QuickStockControlProps {
  items: StockItem[];
  onToggleStock: (id: string) => void;
  onOpenFullEditor: () => void;
}

export const QuickStockControl: React.FC<QuickStockControlProps> = ({
  items,
  onToggleStock,
  onOpenFullEditor,
}) => {
  return (
    <div className="bg-white border border-neutral-200 rounded p-4 flex flex-col justify-between">
      <div>
        <h3 className="text-xs font-bold text-neutral-900 uppercase tracking-wider mb-1">
          QUICK 86 STOCK CONTROL
        </h3>
        <p className="text-[11px] text-neutral-500 mb-4 font-normal">
          Toggling an item immediately hides or marks it sold out on active diner phones in under 500ms.
        </p>

        <div className="space-y-2 text-xs">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-2.5 rounded bg-neutral-50 border border-neutral-200"
            >
              <div>
                <span className="font-bold text-neutral-900 block">{item.name}</span>
                <span className="text-[10px] text-neutral-500 font-normal uppercase tracking-wider">
                  {item.category}
                  {typeof item.price === 'number' ? ` • ₹${item.price}` : ''}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onToggleStock(item.id)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  item.isAvailable
                    ? 'border border-neutral-300 bg-white text-neutral-800 hover:border-neutral-900'
                    : 'border border-red-300 bg-red-50 text-[#E11D23]'
                }`}
              >
                {item.isAvailable ? 'IN STOCK' : 'SOLD OUT (86)'}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-3 border-t border-neutral-200 mt-4">
        <button
          type="button"
          onClick={onOpenFullEditor}
          className="w-full text-center py-2 bg-neutral-900 hover:bg-neutral-800 text-white rounded text-xs font-bold transition-colors uppercase tracking-wider"
        >
          OPEN FULL MENU & PRICE CATALOG →
        </button>
      </div>
    </div>
  );
};
