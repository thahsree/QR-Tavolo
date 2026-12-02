import {
  UserRole,
  OrderStatus,
  SessionStatus,
  ServiceRequestType,
  ServiceRequestStatus,
  PaymentMethod,
  PaymentStatus,
} from './enums';

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  contactPhone?: string | null;
  brandLogoUrl?: string | null;
  brandPrimaryColor: string;
  taxGstPercentage: number;
  serviceChargePercentage: number;
  currency: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiningTable {
  id: string;
  restaurantId: string;
  type?: 'TABLE' | 'ROOM';
  tableNumber: string;
  sectionName: string;
  capacity?: number;
  floorNumber?: string | null;
  qrSecretSalt: string;
  qrVersion: number;
  isActive: boolean;
  createdAt: string;
}

export interface TableSession {
  id: string;
  restaurantId: string;
  tableId: string;
  status: SessionStatus;
  guestCount: number;
  openedAt: string;
  closedAt?: string | null;
  totalAmountPaise: number;
  paidAmountPaise: number;
  table?: DiningTable;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  items?: MenuItem[];
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description?: string | null;
  basePricePaise: number;
  isVeg: boolean;
  isAvailable: boolean; // Instant 86 toggle
  imageUrl?: string | null;
  tags?: string[];
  sortOrder?: number;
  variants?: ItemVariant[];
  modifierGroups?: ModifierGroup[];
}

export interface ItemVariant {
  id: string;
  menuItemId: string;
  name: string;
  priceDeltaPaise: number;
  isDefault: boolean;
}

export interface ModifierGroup {
  id: string;
  menuItemId: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  modifiers: Modifier[];
}

export interface Modifier {
  id: string;
  modifierGroupId: string;
  name: string;
  priceDeltaPaise: number;
  isAvailable: boolean;
}

export interface Order {
  id: string;
  restaurantId: string;
  sessionId: string;
  tableId: string;
  idempotencyKey: string;
  status: OrderStatus;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  placedAt: string;
  acceptedAt?: string | null;
  readyAt?: string | null;
  servedAt?: string | null;
  items: OrderItem[];
  table?: DiningTable;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  itemNameSnapshot: string;
  unitPricePaise: number;
  quantity: number;
  selectedModifiersSnapshot: SelectedModifierSnapshot[];
  specialNotes?: string | null;
  status: OrderStatus;
}

export interface SelectedModifierSnapshot {
  name: string;
  groupName: string;
  priceDeltaPaise: number;
}

export interface OrderEvent {
  id: number;
  orderId: string;
  fromStatus?: OrderStatus | null;
  toStatus: OrderStatus;
  changedByUserId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ServiceRequest {
  id: string;
  restaurantId: string;
  tableId: string;
  type: ServiceRequestType;
  status: ServiceRequestStatus;
  acknowledgedBy?: string | null;
  createdAt: string;
  table?: DiningTable;
}

export interface PaymentRecord {
  id: string;
  restaurantId: string;
  sessionId: string;
  orderId?: string | null;
  gatewayReference?: string | null;
  amountPaise: number;
  method: PaymentMethod;
  status: PaymentStatus;
  idempotencyKey: string;
  createdAt: string;
}
