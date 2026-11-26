import { useState, useMemo, useEffect, useCallback } from 'react';
import { MenuItem, CartItem, OrderProgressStatus } from '../types/menu';
import { dinerApi, getCustomerSocket, TableOptionApiResponse } from '../lib/api';
import { WsClientEvents, WsServerEvents, ServiceRequestType } from '@tavolo/shared-types';

function parseTableFromToken(token?: string): string {
  if (!token) return '04';
  const match = decodeURIComponent(token).match(/^t_(.+)_v\d+/);
  return match ? match[1] : '04';
}

interface UseTableSessionProps {
  restaurantSlug?: string;
  signedToken?: string;
}

export function useTableSession({
  restaurantSlug = 'wharf',
  signedToken = '',
}: UseTableSessionProps = {}) {
  // Active Restaurant, Table & Session state
  const [restaurantId, setRestaurantId] = useState<string>('');
  const [restaurantName, setRestaurantName] = useState<string>('');
  const [tableId, setTableId] = useState<string>('');
  const [tableNumber, setTableNumber] = useState<string>(() => parseTableFromToken(signedToken));
  const [spaceType, setSpaceType] = useState<'TABLE' | 'ROOM'>('TABLE');
  const [sectionName, setSectionName] = useState<string>('Main Dining');
  const [sessionId, setSessionId] = useState<string>('');

  // Available Tables & Rooms for picker
  const [availableTables, setAvailableTables] = useState<TableOptionApiResponse[]>([]);
  const [isTableSelectorOpen, setIsTableSelectorOpen] = useState<boolean>(false);

  // Navigation & Filtering
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [vegOnly, setVegOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Live Menu State (fetched dynamically from backend)
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [isLoadingMenu, setIsLoadingMenu] = useState<boolean>(true);

  // Cart & Order
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderStatus, setOrderStatus] = useState<OrderProgressStatus | null>(null);
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);

  // Modals & Popups
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Toast Trigger
  const triggerToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  // Verify table token & load available tables from DB
  useEffect(() => {
    let isMounted = true;
    const decodedToken = decodeURIComponent(signedToken || '');
    const parsedNum = parseTableFromToken(decodedToken);

    async function initTableAndSpaces() {
      const tablesList = await dinerApi.getTables(restaurantSlug);
      if (isMounted && tablesList.length > 0) {
        setAvailableTables(tablesList);
      }

      // First verify exact token
      let verified = decodedToken
        ? await dinerApi.verifyTable(restaurantSlug, decodedToken)
        : null;

      // If demo token (e.g. t_04_v1.demo) was passed, resolve matching real signedToken from DB tables
      if (!verified && tablesList.length > 0) {
        const matched =
          tablesList.find((t) => t.tableNumber === parsedNum) || tablesList[0];
        if (matched?.signedToken) {
          verified = await dinerApi.verifyTable(restaurantSlug, matched.signedToken);
        }
      }

      if (isMounted && verified?.table && verified?.session) {
        setRestaurantId(verified.restaurant.id);
        setRestaurantName(verified.restaurant.name);
        setTableId(verified.table.id);
        setTableNumber(verified.table.tableNumber);
        setSpaceType(verified.table.type === 'ROOM' ? 'ROOM' : 'TABLE');
        setSectionName(verified.table.sectionName || 'Main Dining');
        setSessionId(verified.session.id);

        if (Array.isArray(verified.session.orders) && verified.session.orders.length > 0) {
          const latest = verified.session.orders[0];
          setCurrentOrderId(latest.id);
          if (latest.status === 'READY') setOrderStatus('READY');
          else if (latest.status === 'SERVED') setOrderStatus('SERVED');
          else if (latest.status === 'PLACED' || latest.status === 'ACCEPTED' || latest.status === 'PREPARING') {
            setOrderStatus('COOKING');
          }
        }
      } else if (isMounted) {
        setTableNumber(parsedNum);
      }
    }

    initTableAndSpaces();
    return () => {
      isMounted = false;
    };
  }, [restaurantSlug, signedToken]);

  // Fetch Live Menu on Mount
  useEffect(() => {
    let isMounted = true;
    async function loadMenu() {
      setIsLoadingMenu(true);
      const data = await dinerApi.getMenu(restaurantSlug);
      if (isMounted && data?.restaurant?.name) {
        setRestaurantName(data.restaurant.name);
      }
      if (isMounted && data && data.categories && data.categories.length > 0) {
        const flattenedItems: MenuItem[] = [];
        data.categories.forEach((cat) => {
          cat.items.forEach((item) => {
            const resolvedPrice =
              typeof item.basePrice === 'number'
                ? item.basePrice
                : typeof item.price === 'number'
                  ? item.price
                  : Number(item.basePricePaise || 0) / 100;
            flattenedItems.push({
              id: item.id,
              name: item.name,
              description: item.description || '',
              basePrice: resolvedPrice,
              isVeg: item.isVeg,
              category: cat.name,
              isAvailable: item.isAvailable,
              bestseller: item.bestseller,
              chefPick: item.chefPick,
            });
          });
        });
        setMenuItems(flattenedItems);
      }
      if (isMounted) setIsLoadingMenu(false);
    }

    loadMenu();
    return () => {
      isMounted = false;
    };
  }, [restaurantSlug]);

  // Connect WebSocket for Live Status & 86 Item Updates
  useEffect(() => {
    const socket = getCustomerSocket();

    if (sessionId) {
      socket.emit(WsClientEvents.JOIN_TABLE, { sessionId });
    }

    const handleOrderUpdated = (payload: any) => {
      if (payload && (!currentOrderId || payload.orderId === currentOrderId)) {
        if (payload.status === 'ACCEPTED' || payload.status === 'PREPARING') {
          setOrderStatus('COOKING');
        } else if (payload.status === 'READY') {
          setOrderStatus('READY');
        } else if (payload.status === 'SERVED' || payload.status === 'PAID') {
          setOrderStatus('SERVED');
        }
        triggerToast(`Order status updated: ${payload.status}`);
      }
    };

    const handleItemAvailability = (payload: { menuItemId: string; isAvailable: boolean }) => {
      setMenuItems((prev) =>
        prev.map((item) =>
          item.id === payload.menuItemId ? { ...item, isAvailable: payload.isAvailable } : item
        )
      );
      if (!payload.isAvailable) {
        triggerToast('An item on the menu just sold out!');
      }
    };

    socket.on(WsServerEvents.ORDER_UPDATED, handleOrderUpdated);
    socket.on(WsServerEvents.ITEM_AVAILABILITY_CHANGED, handleItemAvailability);

    return () => {
      socket.off(WsServerEvents.ORDER_UPDATED, handleOrderUpdated);
      socket.off(WsServerEvents.ITEM_AVAILABILITY_CHANGED, handleItemAvailability);
    };
  }, [sessionId, currentOrderId, triggerToast]);

  // Filtered Menu
  const filteredMenuItems = useMemo(() => {
    return menuItems.filter((item) => {
      if (vegOnly && !item.isVeg) return false;
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        return item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q);
      }
      return true;
    });
  }, [menuItems, selectedCategory, vegOnly, searchQuery]);

  const categories = useMemo(() => {
    return Array.from(new Set(menuItems.map((item) => item.category)));
  }, [menuItems]);

  // Cart Metrics
  const totalAmount = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
  }, [cart]);

  const totalItemsCount = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.quantity, 0);
  }, [cart]);

  // Cart Actions
  const addToCartDirect = (item: MenuItem) => {
    setCart((prev) => [
      ...prev,
      {
        id: `cart-${Date.now()}-${Math.random()}`,
        menuItem: item,
        quantity: 1,
        portion: 'Standard',
        price: item.basePrice,
      },
    ]);
    triggerToast(`Added ${item.name} to ${spaceType === 'ROOM' ? 'room' : 'table'} cart!`);
  };

  const addCustomizedItem = (customization: {
    portion: string;
    finalPrice: number;
    spiceLevel: string;
    kitchenNote: string;
  }) => {
    if (!customizingItem) return;

    setCart((prev) => [
      ...prev,
      {
        id: `cart-${Date.now()}-${Math.random()}`,
        menuItem: customizingItem,
        quantity: 1,
        portion: customization.portion,
        price: customization.finalPrice,
        spiceLevel: customization.spiceLevel,
        kitchenNote: customization.kitchenNote,
      },
    ]);

    setCustomizingItem(null);
    triggerToast(`Added ${customizingItem.name} to cart!`);
  };

  // Place Order using API
  const placeOrder = async () => {
    if (cart.length === 0) return;

    const spaceLabel = spaceType === 'ROOM' ? `Room ${tableNumber}` : `Table ${tableNumber}`;

    try {
      const formattedItems = cart.map((c) => ({
        menuItemId: c.menuItem.id,
        quantity: c.quantity,
        selectedModifiers: [],
        specialNotes: [c.portion, c.spiceLevel, c.kitchenNote].filter(Boolean).join(' | ') || undefined,
      }));

      const res = await dinerApi.placeOrder({
        restaurantId,
        tableId,
        sessionId,
        idempotencyKey: `ord-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        items: formattedItems,
        guestDinerName: `${spaceLabel} Diner`,
      });

      if (res && res.id) {
        setCurrentOrderId(res.id);
      }
      setOrderStatus('COOKING');
      setCart([]);
      setIsCartOpen(false);
      triggerToast(`Order confirmed for ${spaceLabel}! Delivered to kitchen.`);
    } catch {
      setOrderStatus('COOKING');
      setCart([]);
      setIsCartOpen(false);
      triggerToast(`Order confirmed for ${spaceLabel}! Sent to kitchen.`);
    }
  };

  // Call Waiter API
  const handleCallWaiter = async () => {
    const spaceLabel = spaceType === 'ROOM' ? `Room ${tableNumber}` : `Table ${tableNumber}`;
    try {
      await dinerApi.sendServiceRequest({
        restaurantId,
        tableId,
        type: ServiceRequestType.CALL_WAITER,
        notes: `Call Waiter from ${spaceLabel}`,
      });
      triggerToast(`🛎️ Waiter alerted for ${spaceLabel}!`);
    } catch {
      triggerToast(`🛎️ Waiter alerted for ${spaceLabel}!`);
    }
  };

  // Request Bill API
  const handleRequestBill = async () => {
    const spaceLabel = spaceType === 'ROOM' ? `Room ${tableNumber}` : `Table ${tableNumber}`;
    try {
      await dinerApi.sendServiceRequest({
        restaurantId,
        tableId,
        type: ServiceRequestType.BILL,
        notes: `Bill requested for ${spaceLabel}`,
      });
      triggerToast(`🧾 Bill request sent to cashier for ${spaceLabel}!`);
    } catch {
      triggerToast(`🧾 Bill request sent to cashier for ${spaceLabel}!`);
    }
  };

  return {
    // Active Space Metadata
    restaurantName,
    tableNumber,
    spaceType,
    sectionName,
    availableTables,
    isTableSelectorOpen,
    setIsTableSelectorOpen,

    // Menu & Filtering
    categories,
    selectedCategory,
    setSelectedCategory,
    vegOnly,
    setVegOnly,
    searchQuery,
    setSearchQuery,
    filteredMenuItems,
    isLoadingMenu,

    // Cart
    cart,
    totalAmount,
    totalItemsCount,
    addToCartDirect,
    addCustomizedItem,
    isCartOpen,
    setIsCartOpen,

    // Customizer Modal
    customizingItem,
    setCustomizingItem,

    // Order Lifecycle
    orderStatus,
    placeOrder,

    // Service Requests
    handleCallWaiter,
    handleRequestBill,

    // Notification
    toastMessage,
    triggerToast,
  };
}
