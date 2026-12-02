import { io, Socket } from 'socket.io-client';
import {
  WsClientEvents,
  WsServerEvents,
  OrderStatus,
  ServiceRequestType,
} from '@tavolo/shared-types';

// Default to local machine IP or localhost. On Android/iOS simulators, localhost or 10.0.2.2 is typically used.
export const API_BASE_URL = 'http://localhost:4000/api/v1';
export const WS_BASE_URL = 'http://localhost:4000';

let socket: Socket | null = null;

export function getStaffSocket(): Socket {
  if (!socket) {
    socket = io(WS_BASE_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
  }
  return socket;
}

export const staffApi = {
  /**
   * Phone OTP Login verification
   */
  async verifyOtp(phone: string, otp: string) {
    const res = await fetch(`${API_BASE_URL}/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'OTP verification failed');
    }
    return await res.json();
  },

  /**
   * Fetch Restaurant Profile & Contact Phone
   */
  async getRestaurantProfile(restaurantId?: string, restaurantSlug?: string) {
    try {
      const params = new URLSearchParams();
      if (restaurantId) params.set('restaurantId', restaurantId);
      if (restaurantSlug) params.set('restaurantSlug', restaurantSlug);
      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`${API_BASE_URL}/restaurants/profile${query}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.warn('[staffApi] getRestaurantProfile error:', err);
      return null;
    }
  },

  /**
   * Owner: Update Restaurant Contact Phone (displayed on Hotel Room Call Restaurant button)
   */
  async updateRestaurantContact(data: {
    restaurantId?: string;
    restaurantSlug?: string;
    contactPhone: string;
  }) {
    const res = await fetch(`${API_BASE_URL}/restaurants/contact`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = Array.isArray(err.message) ? err.message.join(', ') : err.message;
      throw new Error(msg || `Update contact phone failed: ${res.status}`);
    }
    return await res.json();
  },

  /**
   * Fetch Restaurant Menu Categories & Items
   */
  async getMenu(restaurantSlug: string = 'wharf') {
    try {
      const res = await fetch(`${API_BASE_URL}/menu/${encodeURIComponent(restaurantSlug)}`);
      if (!res.ok) return null;
      return await res.json();
    } catch (err) {
      console.warn('[staffApi] getMenu offline/failed:', err);
      return null;
    }
  },

  /**
   * Add New Menu Item to database
   */
  async createMenuItem(data: {
    restaurantId?: string;
    restaurantSlug?: string;
    name: string;
    description?: string;
    categoryName: string;
    price: number;
    isVeg: boolean;
    imageUrl?: string;
  }) {
    try {
      const res = await fetch(`${API_BASE_URL}/menu/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Failed to create menu item: ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      console.error('[staffApi] createMenuItem error:', err);
      throw err;
    }
  },

  /**
   * Update existing Menu Item in database
   */
  async updateMenuItem(
    menuItemId: string,
    data: {
      name?: string;
      description?: string;
      categoryName?: string;
      price?: number;
      isVeg?: boolean;
      isAvailable?: boolean;
      imageUrl?: string | null;
    }
  ) {
    try {
      const res = await fetch(`${API_BASE_URL}/menu/items/${menuItemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Failed to update menu item: ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      console.error('[staffApi] updateMenuItem error:', err);
      throw err;
    }
  },

  /**
   * Delete a Menu Item from database
   */
  async deleteMenuItem(menuItemId: string) {
    try {
      const res = await fetch(`${API_BASE_URL}/menu/items/${menuItemId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `Failed to delete menu item: ${res.status}`);
      }
      return await res.json();
    } catch (err) {
      console.error('[staffApi] deleteMenuItem error:', err);
      throw err;
    }
  },

  /**
   * Fetch Live Orders for Biller & Kitchen
   */
  async getLiveOrders(restaurantId ?: string) {
      try {
        const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
        const res = await fetch(`${API_BASE_URL}/orders/live${qs}`);
        if (!res.ok) return null;
        return await res.json();
      } catch (err) {
        console.warn('[staffApi] getLiveOrders offline/failed:', err);
        return null;
      }
    },

  /**
   * Fetch All Orders History & Reports
   */
  async getAllOrders(restaurantId ?: string) {
      try {
        const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
        const res = await fetch(`${API_BASE_URL}/orders${qs}`);
        if (!res.ok) return null;
        return await res.json();
      } catch (err) {
        console.warn('[staffApi] getAllOrders offline/failed:', err);
        return null;
      }
    },

  /**
   * Create a manual POS order for a table/room
   */
  async createPosOrder(data: {
      restaurantId?: string;
      tableId: string;
      items: Array<{ menuItemId: string; quantity: number; specialNotes?: string }>;
    }) {
      const res = await fetch(`${API_BASE_URL}/orders/pos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || `POS order creation failed: ${res.status}`);
      }
      return await res.json();
    },

  /**
   * Update Order Status (Accepted, Preparing/Cooking, Ready, Served, Cancelled)
   */
  async updateOrderStatus(orderId: string, status: OrderStatus, rejectionReason ?: string) {
      try {
        const res = await fetch(`${API_BASE_URL}/orders/${orderId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status, rejectionReason }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update status: ${res.status}`);
        }
        return await res.json();
      } catch (err) {
        console.error('[staffApi] updateOrderStatus error:', err);
        throw err;
      }
    },

  /**
   * Toggle 86 Sold Out status for Menu Items
   */
  async toggleItemAvailability(menuItemId: string, isAvailable: boolean) {
      try {
        const res = await fetch(`${API_BASE_URL}/menu/items/${menuItemId}/availability`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isAvailable }),
        });
        if (!res.ok) throw new Error(`Toggle availability failed: ${res.status}`);
        return await res.json();
      } catch (err) {
        console.error('[staffApi] toggleItemAvailability error:', err);
        throw err;
      }
    },

  /**
   * Fetch Active Service Requests (Call waiter / Bill)
   */
  async getPendingServiceRequests(restaurantId ?: string) {
        try {
          const qs = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
          const res = await fetch(`${API_BASE_URL}/service-requests/pending${qs}`);
          if (!res.ok) return null;
          return await res.json();
        } catch (err) {
          console.warn('[staffApi] getPendingServiceRequests error:', err);
          return null;
        }
      },

  /**
   * Resolve a service request
   */
  async resolveServiceRequest(requestId: string) {
        try {
          const res = await fetch(`${API_BASE_URL}/service-requests/${requestId}/resolve`, {
            method: 'PATCH',
          });
          if (!res.ok) throw new Error(`Resolve request failed: ${res.status}`);
          return await res.json();
        } catch (err) {
          console.error('[staffApi] resolveServiceRequest error:', err);
          throw err;
        }
      },

  /**
   * Owner: Get Staff List
   */
  async getStaff(restaurantId ?: string) {
        try {
          const query = restaurantId ? `?restaurantId=${encodeURIComponent(restaurantId)}` : '';
          const res = await fetch(`${API_BASE_URL}/staff${query}`);
          if (!res.ok) return null;
          return await res.json();
        } catch (err) {
          console.warn('[staffApi] getStaff error:', err);
          return null;
        }
      },

  /**
   * Owner: Add Staff Member
   */
  async createStaff(data: {
        restaurantId: string;
        name: string;
        phone: string;
        role: 'BILLER' | 'KITCHEN';
        pinOrCode: string;
      }) {
        try {
          const res = await fetch(`${API_BASE_URL}/staff`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          });
          if (!res.ok) throw new Error(`Create staff failed: ${res.status}`);
          return await res.json();
        } catch (err) {
          console.error('[staffApi] createStaff error:', err);
          throw err;
        }
      },

  /**
   * Owner: Delete Staff Member
   */
  async deleteStaff(staffId: string) {
        try {
          const res = await fetch(`${API_BASE_URL}/staff/${staffId}`, {
            method: 'DELETE',
          });
          if (!res.ok) throw new Error(`Delete staff failed: ${res.status}`);
          return await res.json();
        } catch (err) {
          console.error('[staffApi] deleteStaff error:', err);
          throw err;
        }
      },

  /**
   * Get Tables & Rooms for Restaurant
   */
  async getTables(restaurantId ?: string, restaurantSlug ?: string) {
        try {
          const params = new URLSearchParams();
          if (restaurantId) params.set('restaurantId', restaurantId);
          if (restaurantSlug) params.set('restaurantSlug', restaurantSlug);
          const query = params.toString() ? `?${params.toString()}` : '';
          const res = await fetch(`${API_BASE_URL}/tables${query}`);
          if (!res.ok) return null;
          return await res.json();
        } catch (err) {
          console.warn('[staffApi] getTables error:', err);
          return null;
        }
      },

  /**
   * Create a new Dining Table or Hotel Room
   */
  async createTable(data: {
        restaurantId?: string;
        restaurantSlug?: string;
        type: 'TABLE' | 'ROOM';
        tableNumber: string;
        sectionName: string;
        capacity?: number;
        floorNumber?: string;
      }) {
        const res = await fetch(`${API_BASE_URL}/tables`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = Array.isArray(err.message) ? err.message.join(', ') : err.message;
          throw new Error(msg || `Create table failed: ${res.status}`);
        }
        return await res.json();
      },

  /**
   * Update an existing Dining Table or Hotel Room
   */
  async updateTable(
        tableId: string,
        data: {
        type?: 'TABLE' | 'ROOM';
        tableNumber?: string;
        sectionName?: string;
        capacity?: number;
        floorNumber?: string | null;
      }
      ) {
        const res = await fetch(`${API_BASE_URL}/tables/${tableId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const msg = Array.isArray(err.message) ? err.message.join(', ') : err.message;
          throw new Error(msg || `Update table failed: ${res.status}`);
        }
        return await res.json();
      },

  /**
   * Delete a Dining Table or Hotel Room
   */
  async deleteTable(tableId: string) {
        const res = await fetch(`${API_BASE_URL}/tables/${tableId}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || `Delete table failed: ${res.status}`);
        }
        return await res.json();
      },

  /**
   * Settle active bill on a Table or Hotel Room in DB
   */
  async settleTable(tableId: string, data: { amountPaise: number; method?: string }) {
        const res = await fetch(`${API_BASE_URL}/tables/${tableId}/settle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || `Settle table failed: ${res.status}`);
        }
        return await res.json();
      },
    };
