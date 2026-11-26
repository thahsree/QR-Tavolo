import React, { useState } from 'react';
import { MenuItem, PortionOption } from '../../types/menu';
import { DietaryBadge } from '../ui/DietaryBadge';

interface ItemCustomizerModalProps {
  item: MenuItem | null;
  onClose: () => void;
  onConfirm: (customization: {
    portion: string;
    finalPrice: number;
    spiceLevel: string;
    kitchenNote: string;
  }) => void;
}

const DEFAULT_PORTIONS: PortionOption[] = [
  { label: 'Standard Portion', priceDelta: 0, isDefault: true },
  { label: 'Full Portion (Serves 2-3)', priceDelta: 180 },
];

const SPICE_LEVELS = ['Mild', 'Medium', 'Extra Hot'];

export const ItemCustomizerModal: React.FC<ItemCustomizerModalProps> = ({
  item,
  onClose,
  onConfirm,
}) => {
  const [selectedPortionIndex, setSelectedPortionIndex] = useState<number>(0);
  const [selectedSpice, setSelectedSpice] = useState<string>('Medium');
  const [note, setNote] = useState<string>('');

  if (!item) return null;

  const currentPortion = DEFAULT_PORTIONS[selectedPortionIndex];
  const totalPrice = item.basePrice + currentPortion.priceDelta;

  const handleAdd = () => {
    onConfirm({
      portion: currentPortion.label,
      finalPrice: totalPrice,
      spiceLevel: selectedSpice,
      kitchenNote: note,
    });
  };

  return (
        <div className="fixed inset-0 bg-neutral-900/60 z-50 flex flex-col justify-end">
          <div className="bg-white rounded-t p-4 border-t border-neutral-200 max-h-[85%] overflow-y-auto max-w-md mx-auto w-full shadow-2xl">

            {/* Header */}
            <div className="flex justify-between items-start">
              <div>
                <div className="flex items-center gap-1.5 mb-1">
                  <DietaryBadge isVeg={item.isVeg} />
                  <span className="text-[11px] text-neutral-500 font-bold uppercase tracking-wider">{item.category}</span>
                </div>
                <h3 className="font-bold text-sm text-neutral-900">{item.name}</h3>
                <p className="text-xs font-bold text-neutral-600 mt-0.5">Base: ₹{item.basePrice}</p>
              </div>

              <button
                onClick={onClose}
                className="text-neutral-400 hover:text-neutral-900 font-bold text-base p-1"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>

            <hr className="my-3 border-neutral-200" />

        {/* Portion Selector */}
        <div className="mb-4">
          <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block mb-2">
            SELECT PORTION SIZE
          </label>
          <div className="space-y-1.5">
            {DEFAULT_PORTIONS.map((option, idx) => {
              const isSelected = selectedPortionIndex === idx;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => setSelectedPortionIndex(idx)}
                  className={`w-full p-2.5 rounded border text-left flex justify-between items-center transition-colors ${
                    isSelected
                      ? 'border-[#E11D23] bg-red-50/40 text-neutral-900'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        isSelected ? 'border-[#E11D23] bg-[#E11D23]' : 'border-neutral-300'
                      }`}
                    >
                      {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="text-xs font-bold">{option.label}</span>
                  </div>
                  <span className="text-xs font-bold text-neutral-800">
                    {option.priceDelta === 0 ? 'Included' : `+₹${option.priceDelta}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

                      {/* Spice Level */ }
                      < div className = "mb-4" >
          <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block mb-2">
            SPICE PREFERENCE
          </label>
          <div className="grid grid-cols-3 gap-2">
            {SPICE_LEVELS.map((level) => {
              const isSelected = selectedSpice === level;
              return (
                <button
                  key={level}
                  type="button"
                  onClick={() => setSelectedSpice(level)}
                  className={`py-2 px-1 text-center rounded border text-xs font-bold uppercase tracking-wider transition-colors ${
                    isSelected
                      ? 'border-[#E11D23] bg-red-50 text-[#E11D23]'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                  }`}
                >
                  {level}
                </button>
                    );
            })}
                  </div>
                </div>

                {/* Kitchen Special Note */}
                <div className="mb-4">
                  <label className="text-[11px] font-bold text-neutral-700 uppercase tracking-wider block mb-1">
                    SPECIAL INSTRUCTIONS (OPTIONAL)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Less oil, separate gravy, no onion"
                    className="w-full bg-neutral-50 border border-neutral-300 rounded p-2.5 text-xs text-neutral-900 placeholder-neutral-400 outline-none focus:border-[#E11D23] focus:bg-white"
                  />
                </div>

                {/* Submit */}
                <button
                  type="button"
                  onClick={handleAdd}
                  className="w-full bg-[#E11D23] hover:bg-red-700 text-white font-bold py-3 rounded text-xs uppercase tracking-wider transition-colors active:bg-red-800"
                >
                  ADD TO TABLE TAB (₹{totalPrice}) →
                </button>
              </div>
            </div>
            );
};
