export interface MenuItem {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  isVeg: boolean;
  category: string;
  isAvailable: boolean;
  bestseller?: boolean;
  chefPick?: boolean;
}

export interface PortionOption {
  label: string;
  priceDelta: number;
  isDefault?: boolean;
}

export interface CartItem {
  id: string; // unique cart entry id
  menuItem: MenuItem;
  quantity: number;
  portion: string;
  price: number;
  spiceLevel?: string;
  kitchenNote?: string;
}

export type OrderProgressStatus = 'PLACED' | 'ACCEPTED' | 'COOKING' | 'READY' | 'SERVED';
