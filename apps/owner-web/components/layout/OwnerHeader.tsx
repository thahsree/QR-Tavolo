import React from 'react';

interface OwnerHeaderProps {
  restaurantName: string;
  outletLocation?: string;
  shiftPin: string;
  onDownloadQRs: () => void;
}

export const OwnerHeader: React.FC<OwnerHeaderProps> = ({
  restaurantName,
  outletLocation = 'Main Outlet',
  shiftPin,
  onDownloadQRs,
}) => {
  return (
    <header className="bg-white border-b border-neutral-200 px-6 py-3 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded bg-neutral-900 text-white flex items-center justify-center text-xs font-bold select-none">
          {restaurantName.charAt(0).toUpperCase()}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-bold text-neutral-900 uppercase tracking-wide">
              {restaurantName}
            </h1>
            <span className="text-[9px] bg-red-50 text-[#E11D23] border border-red-200 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
              OWNER PORTAL
            </span>
          </div>
          <p className="text-[11px] text-neutral-500 font-normal">
            {outletLocation} • Operations Management
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onDownloadQRs}
          className="px-3 py-1.5 bg-white border border-neutral-300 hover:border-neutral-900 text-neutral-900 rounded text-xs font-bold transition-colors uppercase tracking-wider flex items-center gap-1.5"
        >
          <svg className="w-3.5 h-3.5 text-neutral-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
          </svg>
          <span>EXPORT TABLE QRS</span>
        </button>
        <div className="text-xs bg-neutral-50 px-2.5 py-1.5 rounded font-bold text-neutral-700 border border-neutral-200 uppercase tracking-wider">
          PIN: <span className="font-mono text-neutral-900">{shiftPin}</span>
        </div>
      </div>
    </header>
  );
};
