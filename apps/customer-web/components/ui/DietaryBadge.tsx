import React from 'react';

interface DietaryBadgeProps {
  isVeg: boolean;
  className?: string;
}

export const DietaryBadge: React.FC<DietaryBadgeProps> = ({ isVeg, className = '' }) => {
  return isVeg ? (
    <span
      className={`badge-veg ${className}`}
      title="Vegetarian"
      aria-label="Vegetarian"
    />
  ) : (
    <span
      className={`badge-nonveg ${className}`}
      title="Non-Vegetarian"
      aria-label="Non-Vegetarian"
    />
  );
};
