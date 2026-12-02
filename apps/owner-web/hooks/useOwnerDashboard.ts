import { useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import { WsClientEvents, WsServerEvents } from '@tavolo/shared-types';
import { DashboardTab } from '../components/layout/OwnerNavbar';
import { StockItem } from '../components/menu/QuickStockControl';
import { FeedOrder } from '../components/orders/LiveOrderFeedTable';
import { KpiData } from '../components/metrics/KpiMetricsGrid';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
const WS_BASE_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export interface OwnerTableItem {
  id: string;
  type: 'TABLE' | 'ROOM';
  tableNumber: string;
  sectionName: string;
  capacity: number;
  floorNumber?: string | null;
  status: string;
  qrDeepLinkUrl?: string;
}

function mapOrderStatus(status: string): FeedOrder['status'] {
  if (status === 'PREPARING') return 'COOKING';
  if (status === 'ACCEPTED' || status === 'READY' || status === 'SERVED' || status === 'PLACED') {
    return status;
  }
  return 'PLACED';
}

export function useOwnerDashboard(restaurantSlug: string = 'wharf') {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string>('');
  const [restaurantContactPhone, setRestaurantContactPhone] = useState<string>('');
  const [isConnected, setIsConnected] = useState<boolean>(false);

  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [orders, setOrders] = useState<FeedOrder[]>([]);
  const [tables, setTables] = useState<OwnerTableItem[]>([]);

  const triggerToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const fetchTables = useCallback(async (restId?: string | null) => {
    try {
      const qs = restId
        ? `restaurantId=${encodeURIComponent(restId)}`
        : `restaurantSlug=${encodeURIComponent(restaurantSlug)}`;
      const res = await fetch(`${API_BASE_URL}/tables?${qs}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data)) {
        setTables(data);
      }
    } catch {
      // Keep current list on transient network error
    }
  }, [restaurantSlug]);

    const fetchOrders = useCallback(async (restId: string) => {
      try {
          const res = await fetch(`${API_BASE_URL}/orders?restaurantId=${encodeURIComponent(restId)}`, {
            cache: 'no-store',
          });
          if(!res.ok) return;
        const data = await res.json();
          if (Array.isArray(data)) {
            const mapped: FeedOrder[] = data.map((o: any) => ({
              id: o.id,
              orderNumber: `#${String(o.id).slice(0, 6).toUpperCase()}`,
              tableNumber: o.table?.tableNumber
                ? `${o.table.type === 'ROOM' ? 'Room' : 'Table'} ${o.table.tableNumber}`
                : 'Table',
              amountPaise: Number(o.totalPaise || 0),
              paymentMethod: 'Table Tab',
              paymentStatus: o.status === 'SERVED' ? 'SUCCESS' : 'Open',
              status: mapOrderStatus(o.status),
            }));
            setOrders(mapped);
          }
        } catch {
          // Network error
        }
      }, []);

    const fetchMenu = useCallback(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/menu/${encodeURIComponent(restaurantSlug)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data?.restaurant?.id) {
          setRestaurantId(data.restaurant.id);
        }
        if (data?.restaurant?.name) {
          setRestaurantName(data.restaurant.name);
        }
        if (data?.restaurant?.contactPhone) {
          setRestaurantContactPhone(data.restaurant.contactPhone);
        } else {
          fetch(`${API_BASE_URL}/restaurants/profile?restaurantSlug=${encodeURIComponent(restaurantSlug)}`, {
            cache: 'no-store',
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((profile) => {
              if (profile?.contactPhone) {
                setRestaurantContactPhone(profile.contactPhone);
              }
            })
            .catch(() => {});
        }
        if (Array.isArray(data?.categories)) {
          const flattened: StockItem[] = [];
          data.categories.forEach((cat: any) => {
            (cat.items || []).forEach((item: any) => {
              flattened.push({
                id: item.id,
                name: item.name,
                category: cat.name || 'Uncategorized',
                isAvailable: item.isAvailable ?? true,
                price:
                  typeof item.price === 'number'
                    ? item.price
                    : Number(item.basePricePaise || 0) / 100,
                isVeg: Boolean(item.isVeg),
              });
            });
          });
          setStockItems(flattened);
        }
        return data?.restaurant?.id || null;
      } catch {
        return null;
      }
    }, [restaurantSlug]);

    useEffect(() => {
      let active = true;
      async function init() {
        const resolvedId = await fetchMenu();
        if (!active) return;
        await fetchTables(resolvedId);
        if (resolvedId) {
          await fetchOrders(resolvedId);
        }
      }
      init();
      return () => {
        active = false;
      };
  }, [fetchMenu, fetchTables, fetchOrders]);

  useEffect(() => {
    if (!restaurantId) return;
    const socket = io(WS_BASE_URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socket.on('connect', () => {
      setIsConnected(true);
      socket.emit(WsClientEvents.JOIN_RESTAURANT, {
        restaurantId,
        role: 'OWNER',
      });
    });

    socket.on('disconnect', () => setIsConnected(false));

    socket.on(WsServerEvents.NEW_ORDER, () => {
      fetchOrders(restaurantId);
      triggerToast('New diner order received!');
    });

    socket.on(WsServerEvents.ORDER_UPDATED, () => {
      fetchOrders(restaurantId);
    });

    socket.on(WsServerEvents.ITEM_AVAILABILITY_CHANGED, (payload: { menuItemId: string; isAvailable: boolean }) => {
      setStockItems((prev) =>
        prev.map((item) =>
          item.id === payload.menuItemId ? { ...item, isAvailable: payload.isAvailable } : item
        )
      );
    });

    return () => {
      socket.disconnect();
    };
}, [restaurantId, fetchOrders, triggerToast]);

const toggleStock = async (id: string) => {
  const target = stockItems.find((i) => i.id === id);
  if (!target) return;
  const next = !target.isAvailable;

  try {
    const res = await fetch(`${API_BASE_URL}/menu/items/${id}/availability`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isAvailable: next }),
    });
    if (!res.ok) throw new Error('Update failed');
    setStockItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, isAvailable: next } : item))
    );
    triggerToast(
      next
        ? `"${target.name}" marked IN STOCK. Restored to live menu.`
        : `"${target.name}" marked SOLD OUT (86). Hidden from diners.`
    );
  } catch {
    triggerToast(`Could not update "${target.name}".`);
  }
};

const addMenuItem = async (input: {
  name: string;
  price: number;
  categoryName: string;
  isVeg: boolean;
}) => {
  try {
    const res = await fetch(`${API_BASE_URL}/menu/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantId: restaurantId || undefined,
        restaurantSlug,
        ...input,
      }),
    });
    if (!res.ok) throw new Error('Failed to create item');
    const created = await res.json();
    setStockItems((prev) => [
      {
        id: created.id,
        name: created.name,
        category: created.category || input.categoryName,
        isAvailable: true,
        price: created.price ?? input.price,
        isVeg: Boolean(created.isVeg),
      },
      ...prev,
    ]);
    triggerToast(`Added "${input.name}" (₹${input.price}) to database.`);
    return true;
  } catch (err: any) {
    triggerToast(err?.message || 'Could not add menu item.');
    return false;
  }
};

const createSpace = async (input: {
  type: 'TABLE' | 'ROOM';
  tableNumber: string;
  sectionName: string;
  capacity?: number;
  floorNumber?: string;
}) => {
  try {
    const res = await fetch(`${API_BASE_URL}/tables`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantId: restaurantId || undefined,
        restaurantSlug,
        ...input,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Create failed');
    }
    const created = await res.json();
    setTables((prev) => [created, ...prev.filter((t) => t.id !== created.id)]);
    triggerToast(`${input.type === 'ROOM' ? 'Room' : 'Table'} ${input.tableNumber} created.`);
    return true;
  } catch (err: any) {
    triggerToast(err?.message || 'Could not create space.');
    return false;
  }
};

const updateSpace = async (
  id: string,
  input: {
    type?: 'TABLE' | 'ROOM';
    tableNumber?: string;
    sectionName?: string;
    capacity?: number;
    floorNumber?: string | null;
  }
) => {
  try {
    const res = await fetch(`${API_BASE_URL}/tables/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'Update failed');
    }
    const updated = await res.json();
    setTables((prev) => prev.map((t) => (t.id === id ? updated : t)));
    triggerToast(`Updated ${updated.type === 'ROOM' ? 'Room' : 'Table'} ${updated.tableNumber}.`);
    return true;
  } catch (err: any) {
    triggerToast(err?.message || 'Could not update space.');
    return false;
  }
};

const deleteSpace = async (id: string, label: string) => {
  try {
    const res = await fetch(`${API_BASE_URL}/tables/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Delete failed');
    setTables((prev) => prev.filter((t) => t.id !== id));
    triggerToast(`${label} deleted.`);
  } catch (err: any) {
    triggerToast(err?.message || 'Could not delete space.');
  }
};

const updateRestaurantContactPhone = async (contactPhone: string): Promise<boolean> => {
  try {
    const res = await fetch(`${API_BASE_URL}/restaurants/contact`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        restaurantId: restaurantId || undefined,
        restaurantSlug,
        contactPhone: contactPhone.trim(),
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = Array.isArray(err.message) ? err.message.join(', ') : err.message;
      throw new Error(msg || 'Could not update restaurant phone number.');
    }
    const updated = await res.json();
    setRestaurantContactPhone(updated.contactPhone || contactPhone.trim());
    triggerToast(`Restaurant phone updated to ${updated.contactPhone || contactPhone.trim()}.`);
    return true;
  } catch (err: any) {
    triggerToast(err?.message || 'Could not update restaurant phone number.');
    return false;
  }
};

const totalSalesPaise = orders.reduce((acc, o) => acc + o.amountPaise, 0);
const occupiedCount = tables.filter((t) => t.status !== 'VACANT').length;
const kpis: KpiData = {
  ordersToday: orders.length,
  ordersTrend: isConnected ? '● Live Sync Active' : 'Connecting...',
  grossSalesTodayPaise: totalSalesPaise,
  salesBreakdown: `${tables.length} Total Spaces • ${stockItems.filter((s) => s.isAvailable).length} Items In Stock`,
  avgOrderValuePaise: orders.length > 0 ? Math.round(totalSalesPaise / orders.length) : 0,
  aovLiftPercentage: orders.length > 0 ? 'Live' : '0%',
  qrAdoptionRate: tables.length > 0 ? Math.round((occupiedCount / tables.length) * 100) : 0,
};

return {
  activeTab,
  setActiveTab,
  restaurantName,
  restaurantContactPhone,
  updateRestaurantContactPhone,
  isConnected,
  toastMessage,
  triggerToast,
  stockItems,
  toggleStock,
  addMenuItem,
  orders,
  tables,
  createSpace,
  updateSpace,
  deleteSpace,
  kpis,
};
}
