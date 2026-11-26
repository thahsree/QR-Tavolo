export enum UserRole {
  OWNER = 'OWNER',
  SECONDARY_ADMIN = 'SECONDARY_ADMIN',
  MANAGER = 'MANAGER',
  BILLER = 'BILLER',
  WAITER = 'WAITER',
  KITCHEN = 'KITCHEN',
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
}

export enum OrderStatus {
  PLACED = 'PLACED',
  ACCEPTED = 'ACCEPTED',
  PREPARING = 'PREPARING',
  READY = 'READY',
  SERVED = 'SERVED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum SessionStatus {
  OPEN = 'OPEN',
  BILL_REQUESTED = 'BILL_REQUESTED',
  PAID = 'PAID',
  CLOSED = 'CLOSED',
}

export enum ServiceRequestType {
  CALL_WAITER = 'CALL_WAITER',
  WATER = 'WATER',
  CLEAN_TABLE = 'CLEAN_TABLE',
  BILL = 'BILL',
}

export enum ServiceRequestStatus {
  PENDING = 'PENDING',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  RESOLVED = 'RESOLVED',
}

export enum PaymentMethod {
  UPI = 'UPI',
  CARD = 'CARD',
  CASH = 'CASH',
  NET_BANKING = 'NET_BANKING',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum DietaryType {
  VEG = 'VEG',
  NON_VEG = 'NON_VEG',
  VEGAN = 'VEGAN',
  CONTAINS_EGG = 'CONTAINS_EGG',
}
