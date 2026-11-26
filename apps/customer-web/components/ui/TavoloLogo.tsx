import React from 'react';

interface TavoloLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const TavoloLogo: React.FC<TavoloLogoProps> = ({
  size = 'md',
  showTagline = false,
}) => {
  const sizeClasses = {
    sm: {
      qr: 'px-1.5 py-0.5 text-xs rounded-md mr-1',
      text: 'text-sm',
      triangle: 'top-[2px] left-[2.5px] border-l-[2.5px] border-r-[2.5px] border-b-[4.5px]',
    },
    md: {
      qr: 'px-2 py-0.5 text-xs rounded-lg mr-1.5 shadow-sm',
      text: 'text-base',
      triangle: 'top-[3px] left-[3.5px] border-l-[3.5px] border-r-[3.5px] border-b-[6px]',
    },
    lg: {
      qr: 'px-2.5 py-1 text-sm rounded-xl mr-2 shadow-sm',
      text: 'text-2xl',
      triangle: 'top-[4px] left-[5px] border-l-[5px] border-r-[5px] border-b-[8px]',
    },
  }[size];

  return (
    <div className="flex flex-col">
      <div className="flex items-center tracking-tight select-none">
        {/* Red Rounded QR Mark */}
        <span
          className={`text-white bg-[#E11D23] font-black font-mono ${sizeClasses.qr}`}
        >
          QR
        </span>

        {/* TAVOLO Wordmark with Red Triangle in 'A' */}
        <span
          className={`font-black tracking-wider text-neutral-900 flex items-center ${sizeClasses.text}`}
        >
          T
          <span className="relative inline-block">
            A
            <span
              className={`absolute border-l-transparent border-r-transparent border-b-[#E11D23] ${sizeClasses.triangle}`}
            />
          </span>
          VOLO
        </span>
      </div>

      {showTagline && (
        <span className="text-[9px] tracking-widest text-neutral-400 font-semibold uppercase mt-0.5">
          SCAN • ORDER • ENJOY
        </span>
      )}
    </div>
  );
};
