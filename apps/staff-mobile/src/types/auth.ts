export type AppRole = 'OWNER' | 'BILLER' | 'KITCHEN';

export interface AuthenticatedUser {
  id: string;
  name: string;
  phone: string;
  role: AppRole;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug?: string;
  restaurantCurrency?: string;
  restaurantTaxPercentage?: number;
  restaurantContactPhone?: string | null;
  outletLocation?: string;
  assignedCategory?: string;
}

export interface ManagedStaffMember {
  id: string;
  name: string;
  phone: string;
  role: 'BILLER' | 'KITCHEN';
  assignedCategory?: string;
  isActive: boolean;
  joinedAt: string;
}
