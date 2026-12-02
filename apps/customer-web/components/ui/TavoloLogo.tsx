import React from 'react';

interface TavoloLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<TavoloLogoProps['size']>, string> = {
  sm: 'w-32',
  md: 'w-48',
  lg: 'w-64 sm:w-72',
};

/**
 * Renders the official QR Tavolo brand lockup image (`/tavolo-logo.png`).
 */
export const TavoloLogo: React.FC<TavoloLogoProps> = ({
  size = 'md',
  className = '',
}) => {
  return (
    <div className={`inline-flex items-center justify-center select-none ${className}`}>
      <img
        src="/tavolo-logo.png"
        alt="QR Tavolo — Scan • Order • Enjoy"
        width={2172}
        height={724}
        className={`${SIZE_CLASSES[size]} h-auto object-contain mix-blend-multiply`}
      />
    </div>
  );
};
