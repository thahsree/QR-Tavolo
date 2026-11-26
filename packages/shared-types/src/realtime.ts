import { Order, ServiceRequest } from './models';
import { OrderStatus } from './enums';

export enum WsClientEvents {
  JOIN_RESTAURANT = 'restaurant:join',
  LEAVE_RESTAURANT = 'restaurant:leave',
  JOIN_TABLE = 'table:join',
  ORDER_ACK = 'order:ack',
}

export enum WsServerEvents {
  NEW_ORDER = 'order:new',
  ORDER_UPDATED = 'order:updated',
  SERVICE_REQUEST_NEW = 'service:new',
  SERVICE_REQUEST_RESOLVED = 'service:resolved',
  ITEM_AVAILABILITY_CHANGED = 'menu:item_availability',
  SESSION_CLOSED = 'session:closed',
}

export interface NewOrderPayload {
  order: Order;
  soundAlert: boolean;
  priority: 'NORMAL' | 'HIGH';
}

export interface OrderUpdatedPayload {
  orderId: string;
  tableNumber: string;
  status: OrderStatus;
  updatedAt: string;
}

export interface ServiceRequestPayload {
  request: ServiceRequest;
  soundAlert: boolean;
}

export interface ItemAvailabilityPayload {
  menuItemId: string;
  isAvailable: boolean;
}
