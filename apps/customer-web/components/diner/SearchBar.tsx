import React from 'react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search menu by name or ingredient...',
}) => {
  return (
      <div className="px-4 pt-3 pb-2 bg-white">
        <div className="relative flex items-center">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full bg-neutral-50 border border-neutral-300 focus:border-[#E11D23] focus:bg-white text-xs px-3.5 py-2 rounded outline-none transition-colors placeholder-neutral-400 font-normal"
          />
          {value ? (
            <button
              onClick={() => onChange('')}
              className="absolute right-3 text-xs text-neutral-400 hover:text-neutral-700 font-bold p-1"
            >
              ✕
            </button>
          ) : (
          <svg className="w-3.5 h-3.5 text-neutral-400 absolute right-3 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          )}
        </div>
      </div>
      );
};
