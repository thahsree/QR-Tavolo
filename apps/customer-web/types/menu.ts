export interface PortionOption {
  label: string;
  priceDelta: number;
  isDefault?: boolean;
}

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
  variants?: PortionOption[];
}

export interface CartItem {
  id: string; // unique cart entry id per item + customization
  menuItem: MenuItem;
  quantity: number;
  portion: string;
  price: number;
  spiceLevel?: string;
  kitchenNote?: string;
}

export type OrderProgressStatus = 'PLACED' | 'ACCEPTED' | 'COOKING' | 'READY' | 'SERVED';

export interface PlacedOrderItem {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  specialNotes?: string | null;
}

export interface PlacedOrder {
  id: string;
  rawStatus: string;
  status: OrderProgressStatus;
  subtotal: number;
  tax: number;
  total: number;
  placedAt: string;
  items: PlacedOrderItem[];
}

export function mapApiOrderStatus(status?: string): OrderProgressStatus {
  switch ((status || '').toUpperCase()) {
    case 'ACCEPTED':
      return 'ACCEPTED';
    case 'PREPARING':
    case 'COOKING':
      return 'COOKING';
    case 'READY':
      return 'READY';
    case 'SERVED':
    case 'PAID':
      return 'SERVED';
    default:
      return 'PLACED';
  }
}

const CUSTOMIZABLE_CATEGORIES = new Set(['Starters', 'Mains', 'Main Courses']);

export function isItemCustomizable(item: MenuItem): boolean {
  return Boolean(
    (item.variants && item.variants.length > 0) ||
      CUSTOMIZABLE_CATEGORIES.has(item.category)
  );
}
