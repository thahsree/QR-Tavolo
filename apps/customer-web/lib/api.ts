import { io, Socket } from 'socket.io-client';
import {
  CreateOrderDto,
  CreateServiceRequestDto,
} from '@tavolo/shared-types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
const WS_BASE_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

let socket: Socket | null = null;

export function getCustomerSocket(): Socket {
  if (!socket) {
    socket = io(WS_BASE_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });
  }
  return socket;
}

export interface MenuItemApiResponse {
  id: string;
  name: string;
  description?: string;
  basePrice?: number;
  price?: number;
  basePricePaise?: number;
  isVeg: boolean;
  category: string;
  isAvailable: boolean;
  bestseller?: boolean;
  chefPick?: boolean;
  imageUrl?: string;
  variants?: {
    id: string;
    name: string;
    priceDeltaPaise: number;
    isDefault?: boolean;
  }[];
}

export interface MenuApiResponse {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    contactPhone?: string | null;
  };
  categories: {
    id: string;
    name: string;
    items: MenuItemApiResponse[];
  }[];
}

export interface TableOptionApiResponse {
  id: string;
  restaurantId: string;
  type: 'TABLE' | 'ROOM';
  tableNumber: string;
  sectionName: string;
  capacity?: number;
  floorNumber?: string | null;
  signedToken: string;
  qrDeepLinkUrl: string;
  status: string;
}

export const dinerApi = {
  /**
   * Fetch all active Tables & Hotel Rooms for a restaurant
   */
  async getTables(restaurantSlug: string = 'wharf'): Promise<TableOptionApiResponse[]> {
    try {
      const res = await fetch(
        `${API_BASE_URL}/tables?restaurantSlug=${encodeURIComponent(restaurantSlug)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    } catch (err) {
      console.warn('[dinerApi] getTables network error:', err);
      return [];
    }
  },

  /**
   * Fetch restaurant menu categories & items by slug
   */
  async getMenu(restaurantSlug: string): Promise<MenuApiResponse | null> {
    try {
      const res = await fetch(`${API_BASE_URL}/menu/${encodeURIComponent(restaurantSlug)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        console.warn(`[dinerApi] fetchMenu returned ${res.status}`);
        return null;
      }
      return await res.json();
    } catch (err) {
      console.warn('[dinerApi] fetchMenu network error, using fallback:', err);
      return null;
    }
  },

  /**
   * Verify QR code access & get session info
   */
  async verifyTable(slug: string, token: string) {
    try {
      const res = await fetch(
        `${API_BASE_URL}/tables/verify?slug=${encodeURIComponent(slug)}&token=${encodeURIComponent(token)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.warn('[dinerApi] verifyTable error:', err);
      return null;
    }
  },

  /**
   * Submit diner order to kitchen
   */
  async placeOrder(orderData: CreateOrderDto) {
    try {
      const res = await fetch(`${API_BASE_URL}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'idempotency-key': orderData.idempotencyKey || `ord-${Date.now()}`,
        },
        body: JSON.stringify(orderData),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || `Order creation failed with status ${res.status}`);
      }

      return await res.json();
    } catch (err) {
      console.error('[dinerApi] placeOrder error:', err);
      throw err;
    }
  },

  /**
   * Send floor service request (Call Waiter / Bill Request)
   */
  async sendServiceRequest(payload: CreateServiceRequestDto) {
    try {
      const res = await fetch(`${API_BASE_URL}/service-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        throw new Error(`Service request failed with status ${res.status}`);
      }

      return await res.json();
    } catch (err) {
      console.error('[dinerApi] sendServiceRequest error:', err);
      throw err;
    }
  },

  /**
   * Send WhatsApp OTP to verify guest mobile before room ordering
   */
  async sendRoomWhatsappOtp(payload: {
    restaurantId: string;
    tableId: string;
    sessionId: string;
    phone: string;
  }) {
    const res = await fetch(`${API_BASE_URL}/tables/room-otp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
      throw new Error(msg || `Could not send WhatsApp OTP (${res.status})`);
    }
    return data as {
      success: boolean;
      deliveryMode: 'WHATSAPP_CLOUD' | 'DUMMY';
      phone: string;
      expiresInSeconds: number;
      message: string;
      demoOtp?: string;
    };
  },

  /**
   * Verify WhatsApp OTP for an active room session
   */
  async verifyRoomWhatsappOtp(payload: {
    restaurantId: string;
    tableId: string;
    sessionId: string;
    phone: string;
    otp: string;
  }) {
    const res = await fetch(`${API_BASE_URL}/tables/room-otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
      throw new Error(msg || `OTP verification failed (${res.status})`);
    }
    return data as {
      verified: boolean;
      sessionId: string;
      verifiedGuestPhone: string;
    };
  },
};
