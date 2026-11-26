import React from 'react';

interface ToastProps {
  message: string | null;
}

export const Toast: React.FC<ToastProps> = ({ message }) => {
  if (!message) return null;

  return (
    <div className="fixed top-5 right-5 z-50 bg-neutral-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-xl flex items-center gap-2 border-l-4 border-[#E11D23] animate-fade-in pointer-events-none">
      <span>🔔</span>
      <span>{message}</span>
    </div>
  );
};
