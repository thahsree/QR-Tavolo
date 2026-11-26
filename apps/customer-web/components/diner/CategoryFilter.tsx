import React from 'react';
import { DietaryBadge } from '../ui/DietaryBadge';

interface CategoryFilterProps {
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  vegOnly: boolean;
  onToggleVegOnly: () => void;
}

export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  categories,
  selectedCategory,
  onSelectCategory,
  vegOnly,
  onToggleVegOnly,
}) => {
  return (
    <div className="px-4 py-2.5 bg-white flex items-center gap-2 overflow-x-auto hide-scrollbar border-b border-neutral-200 text-xs">
      {/* All Option */}
      <button
        type="button"
        onClick={() => onSelectCategory('All')}
        className={`px-3 py-1.5 rounded font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${
          selectedCategory === 'All'
            ? 'bg-neutral-900 text-white'
            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
        }`}
      >
        All
      </button>

      {/* Veg Only Toggle */}
      <button
        type="button"
        onClick={onToggleVegOnly}
        className={`px-3 py-1.5 rounded font-bold uppercase tracking-wider whitespace-nowrap flex items-center gap-1.5 border transition-colors ${
          vegOnly
            ? 'bg-emerald-50 border-emerald-600 text-emerald-800'
            : 'bg-neutral-100 border-neutral-200 text-neutral-700 hover:bg-neutral-200'
        }`}
      >
        <DietaryBadge isVeg={true} />
        <span>Veg Only</span>
      </button>

      {/* Category Tabs */}
      {categories.map((cat) => (
        <button
          key={cat}
          type="button"
          onClick={() => onSelectCategory(cat)}
          className={`px-3 py-1.5 rounded font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${
            selectedCategory === cat
              ? 'bg-neutral-900 text-white'
              : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
          }`}
        >
          {cat}
        </button>
      ))}
    </div>
  );
};
