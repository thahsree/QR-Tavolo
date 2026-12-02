import { useState, useMemo, useEffect, useCallback } from 'react';
import {
  MenuItem,
  CartItem,
  OrderProgressStatus,
  PlacedOrder,
  isItemCustomizable,
  mapApiOrderStatus,
} from '../types/menu';
import { dinerApi, getCustomerSocket, TableOptionApiResponse } from '../lib/api';
import { WsClientEvents, WsServerEvents, ServiceRequestType } from '@tavolo/shared-types';

function toPlacedOrder(apiOrder: any): PlacedOrder {
  const rawStatus = String(apiOrder?.status || 'PLACED').toUpperCase();
  return {
    id: String(apiOrder?.id || ''),
    rawStatus,
    status: mapApiOrderStatus(rawStatus),
    subtotal: Number(apiOrder?.subtotalPaise || 0) / 100,
    tax: Number(apiOrder?.taxPaise || 0) / 100,
    total: Number(apiOrder?.totalPaise || 0) / 100,
    placedAt: apiOrder?.placedAt || new Date().toISOString(),
    items: Array.isArray(apiOrder?.items)
      ? apiOrder.items.map((item: any) => ({
          id: String(item.id || `${apiOrder?.id}-${item.menuItemId || Math.random()}`),
          name: item.itemNameSnapshot || item.menuItem?.name || 'Menu Item',
          quantity: Number(item.quantity || 1),
          unitPrice: Number(item.unitPricePaise || 0) / 100,
          specialNotes: item.specialNotes || null,
        }))
      : [],
  };
}

function getCartVariantSignature(
  menuItemId: string,
  portion: string,
  spiceLevel?: string,
  kitchenNote?: string
): string {
  return [
    menuItemId,
    portion.trim(),
    (spiceLevel || '').trim(),
    (kitchenNote || '').trim(),
  ].join('::');
}

function decodeTokenSafely(token?: string): string {
  if (!token) return '';
  try {
    return decodeURIComponent(token);
  } catch {
    return token;
  }
}

function parseTableFromToken(token?: string): string {
  const decoded = decodeTokenSafely(token);
  if (!decoded) return '';
  const match = decoded.match(/^t_(.+)_v\d+/);
  return match ? match[1] : '';
}

interface UseTableSessionProps {
  restaurantSlug?: string;
  signedToken?: string;
  browseOnly?: boolean;
}

export function useTableSession({
  restaurantSlug = 'wharf',
  signedToken = '',
  browseOnly = false,
}: UseTableSessionProps = {}) {
  // Active Restaurant, Table & Session state
  const [restaurantId, setRestaurantId] = useState<string>('');
  const [restaurantName, setRestaurantName] = useState<string>('');
  const [restaurantPhone, setRestaurantPhone] = useState<string>('');
  const [tableId, setTableId] = useState<string>('');
  const [tableNumber, setTableNumber] = useState<string>(() =>
    browseOnly ? '' : parseTableFromToken(signedToken)
  );
  const [spaceType, setSpaceType] = useState<'TABLE' | 'ROOM'>('TABLE');
  const [sectionName, setSectionName] = useState<string>('Main Dining');
  const [sessionId, setSessionId] = useState<string>('');
  const [verifiedGuestPhone, setVerifiedGuestPhone] = useState<string>('');

  // Available Tables & Rooms for picker
  const [availableTables, setAvailableTables] = useState<TableOptionApiResponse[]>([]);
  const [isTableSelectorOpen, setIsTableSelectorOpen] = useState<boolean>(false);
  const [isVerifyingSession, setIsVerifyingSession] = useState<boolean>(
    () => !browseOnly && Boolean(signedToken)
  );

  // Navigation & Filtering
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [vegOnly, setVegOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Live Menu State (fetched dynamically from backend)
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [isLoadingMenu, setIsLoadingMenu] = useState<boolean>(true);

  // Cart & Order
  const [cart, setCart] = useState<CartItem[]>([]);
  const [placedOrders, setPlacedOrders] = useState<PlacedOrder[]>([]);
  const [orderStatus, setOrderStatus] = useState<OrderProgressStatus | null>(null);
  const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState<boolean>(false);

  // Modals & Popups
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [repeatingItem, setRepeatingItem] = useState<MenuItem | null>(null);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Toast Trigger
  const triggerToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const refreshTables = useCallback(async (): Promise<TableOptionApiResponse[]> => {
    const tablesList = await dinerApi.getTables(restaurantSlug);
    if (Array.isArray(tablesList)) {
      setAvailableTables(tablesList);
      return tablesList;
    }
    return [];
  }, [restaurantSlug]);

  // Verify table token & load available tables from DB
  useEffect(() => {
    let isMounted = true;
    const decodedToken = decodeTokenSafely(signedToken);
    const parsedNum = parseTableFromToken(decodedToken);

    async function initTableAndSpaces() {
      if (!browseOnly && decodedToken) {
        setIsVerifyingSession(true);
      }

      try {
        const tablesList = await dinerApi.getTables(restaurantSlug);
        if (isMounted && Array.isArray(tablesList)) {
          setAvailableTables(tablesList);
        }

        // Browse-only routes never open or join a table session
        if (browseOnly || !decodedToken) {
          if (isMounted) {
            setRestaurantId('');
            setTableId('');
            setTableNumber('');
            setSessionId('');
            setVerifiedGuestPhone('');
            setCart([]);
            setPlacedOrders([]);
            setOrderStatus(null);
            setCurrentOrderId(null);
          }
          return;
        }

        // Verify exact signed token
        let verified = await dinerApi.verifyTable(restaurantSlug, decodedToken);

        // Resolve seeded table only for explicit demo tokens matching table number
        if (!verified && decodedToken.endsWith('.demo') && parsedNum && tablesList.length > 0) {
          const matched = tablesList.find((t) => t.tableNumber === parsedNum);
          if (matched?.signedToken) {
            verified = await dinerApi.verifyTable(restaurantSlug, matched.signedToken);
          }
        }

        if (isMounted && verified?.table && verified?.session) {
          setRestaurantId(verified.restaurant.id);
          setRestaurantName(verified.restaurant.name);
          setRestaurantPhone(verified.restaurant.contactPhone || '');
          setTableId(verified.table.id);
          setTableNumber(verified.table.tableNumber);
          setSpaceType(verified.table.type === 'ROOM' ? 'ROOM' : 'TABLE');
          setSectionName(verified.table.sectionName || 'Main Dining');
          setSessionId(verified.session.id);
          setVerifiedGuestPhone(verified.session.verifiedGuestPhone || '');

          if (Array.isArray(verified.session.orders) && verified.session.orders.length > 0) {
            const normalizedOrders = verified.session.orders.map(toPlacedOrder);
            setPlacedOrders(normalizedOrders);
            const latest = normalizedOrders[0];
            setCurrentOrderId(latest.id);
            setOrderStatus(latest.status);
          } else {
            setPlacedOrders([]);
            setCurrentOrderId(null);
            setOrderStatus(null);
          }

          // Refresh list so newly opened table reflects occupied status in selector
          const updatedTables = await dinerApi.getTables(restaurantSlug);
          if (isMounted && Array.isArray(updatedTables)) {
            setAvailableTables(updatedTables);
          }
        } else if (isMounted) {
          setRestaurantId('');
          setTableId('');
          setTableNumber('');
          setSessionId('');
          setVerifiedGuestPhone('');
          setPlacedOrders([]);
          triggerToast('Invalid or unavailable table session. Please choose a vacant table.');
        }
      } finally {
        if (isMounted) {
          setIsVerifyingSession(false);
        }
      }
    }

    initTableAndSpaces();
    return () => {
      isMounted = false;
    };
  }, [restaurantSlug, signedToken, browseOnly, triggerToast]);

  // Refresh live table occupancy whenever the table selector opens
  useEffect(() => {
    if (isTableSelectorOpen) {
      refreshTables();
    }
  }, [isTableSelectorOpen, refreshTables]);

  // Fetch Live Menu on Mount
  useEffect(() => {
    let isMounted = true;
    async function loadMenu() {
      setIsLoadingMenu(true);
      const data = await dinerApi.getMenu(restaurantSlug);
      if (isMounted && data?.restaurant?.name) {
        setRestaurantName(data.restaurant.name);
      }
      if (isMounted && data?.restaurant?.contactPhone) {
        setRestaurantPhone((curr) => curr || data.restaurant.contactPhone || '');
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
              variants: Array.isArray(item.variants)
                ? item.variants.map((v) => ({
                    label: v.name,
                    priceDelta: Math.round(Number(v.priceDeltaPaise || 0) / 100),
                    isDefault: v.isDefault,
                  }))
                : undefined,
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

    const joinTableRoom = () => {
      if (sessionId) {
        socket.emit(WsClientEvents.JOIN_TABLE, { sessionId });
      }
    };

    joinTableRoom();
    socket.on('connect', joinTableRoom);

    const handleOrderUpdated = (payload: any) => {
      if (!payload?.status) return;
      const rawStatus = String(payload.status).toUpperCase();
      const mappedStatus = mapApiOrderStatus(rawStatus);

      setPlacedOrders((prev) =>
        prev.map((order) =>
          !payload.orderId || order.id === payload.orderId
            ? { ...order, rawStatus, status: mappedStatus }
            : order
        )
      );

      if (!currentOrderId || payload.orderId === currentOrderId) {
        setOrderStatus(mappedStatus);
      }
      triggerToast(`Order status updated: ${rawStatus === 'PREPARING' ? 'COOKING' : rawStatus}`);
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
      socket.off('connect', joinTableRoom);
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

  const cartQuantityByItemId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const entry of cart) {
      counts[entry.menuItem.id] = (counts[entry.menuItem.id] || 0) + entry.quantity;
    }
    return counts;
  }, [cart]);

  const lastRepeatingCartEntry = useMemo(() => {
    if (!repeatingItem) return null;
    for (let i = cart.length - 1; i >= 0; i--) {
      if (cart[i].menuItem.id === repeatingItem.id) {
        return cart[i];
      }
    }
    return null;
  }, [cart, repeatingItem]);

  const canOrder = !browseOnly && Boolean(restaurantId && tableId && sessionId);

  const requireOrderAccess = useCallback((): boolean => {
    if (canOrder) return true;
    triggerToast(
      browseOnly
        ? 'Browse-only mode: select an available table to order.'
        : 'No verified table session. Please select an available table to order.'
    );
    return false;
  }, [browseOnly, canOrder, triggerToast]);

  const openCustomizer = useCallback(
    (item: MenuItem) => {
      if (!requireOrderAccess()) return;
      setCustomizingItem(item);
    },
    [requireOrderAccess]
  );

  const openCart = useCallback(() => {
    if (!requireOrderAccess()) return;
    setIsCartOpen(true);
  }, [requireOrderAccess]);

  const upsertCartEntry = useCallback(
    (newEntry: Omit<CartItem, 'id'>) => {
      const targetSig = getCartVariantSignature(
        newEntry.menuItem.id,
        newEntry.portion,
        newEntry.spiceLevel,
        newEntry.kitchenNote
      );

      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (c) =>
            getCartVariantSignature(
              c.menuItem.id,
              c.portion,
              c.spiceLevel,
              c.kitchenNote
            ) === targetSig
        );

        if (existingIdx >= 0) {
          return prev.map((c, idx) =>
            idx === existingIdx
              ? { ...c, quantity: c.quantity + newEntry.quantity }
              : c
          );
        }

        return [
          ...prev,
          {
            ...newEntry,
            id: `cart-${Date.now()}-${Math.random()}`,
          },
        ];
      });
    },
    []
  );

  // Cart Actions
  const addToCartDirect = (item: MenuItem, quantity: number = 1) => {
    if (!requireOrderAccess()) return;
    upsertCartEntry({
      menuItem: item,
      quantity,
      portion: 'Standard',
      price: item.basePrice,
    });
    triggerToast(`Added ${item.name} to ${spaceType === 'ROOM' ? 'room' : 'table'} cart!`);
  };

  const addCustomizedItem = (customization: {
    portion: string;
    finalPrice: number;
    spiceLevel: string;
    kitchenNote: string;
    quantity?: number;
  }) => {
    if (!requireOrderAccess() || !customizingItem) return;

    const qty = Math.max(1, customization.quantity ?? 1);
    upsertCartEntry({
      menuItem: customizingItem,
      quantity: qty,
      portion: customization.portion,
      price: customization.finalPrice,
      spiceLevel: customization.spiceLevel,
      kitchenNote: customization.kitchenNote,
    });

    setCustomizingItem(null);
    triggerToast(`Added ${qty}x ${customizingItem.name} to cart!`);
  };

  const updateCartItemQuantity = (cartItemId: string, delta: number) => {
    if (!requireOrderAccess()) return;
    setCart((prev) =>
      prev
        .map((entry) =>
          entry.id === cartItemId
            ? { ...entry, quantity: entry.quantity + delta }
            : entry
        )
        .filter((entry) => entry.quantity > 0)
    );
  };

  const incrementMenuItem = (item: MenuItem) => {
    if (!requireOrderAccess() || !item.isAvailable) return;
    if (!isItemCustomizable(item)) {
      addToCartDirect(item, 1);
      return;
    }

    const existingEntries = cart.filter((c) => c.menuItem.id === item.id);
    if (existingEntries.length === 0) {
      openCustomizer(item);
    } else {
      setRepeatingItem(item);
    }
  };

  const decrementMenuItem = (item: MenuItem) => {
    if (!requireOrderAccess()) return;
    const existingEntries = cart.filter((c) => c.menuItem.id === item.id);
    if (existingEntries.length === 0) return;

    if (existingEntries.length === 1) {
      updateCartItemQuantity(existingEntries[0].id, -1);
      return;
    }

    // Standard Swiggy/Zomato pattern when item has multiple distinct customizations in cart
    setIsCartOpen(true);
    triggerToast('Multiple portions in tab — adjust the one you want below.');
  };

  const repeatLastCustomization = () => {
    if (!requireOrderAccess() || !lastRepeatingCartEntry) return;
    const entryName = lastRepeatingCartEntry.menuItem.name;
    updateCartItemQuantity(lastRepeatingCartEntry.id, 1);
    setRepeatingItem(null);
    triggerToast(`Added another ${entryName}!`);
  };

  const chooseNewCustomization = () => {
    if (!repeatingItem) return;
    const item = repeatingItem;
    setRepeatingItem(null);
    openCustomizer(item);
  };

  const sendRoomWhatsappOtp = async (phone: string) => {
    if (!requireOrderAccess()) {
      throw new Error('Table session is not active.');
    }
    const res = await dinerApi.sendRoomWhatsappOtp({
      restaurantId,
      tableId,
      sessionId,
      phone,
    });
    triggerToast(
      res.demoOtp
        ? `Test WhatsApp OTP: ${res.demoOtp} (sent to ${res.phone})`
        : `WhatsApp OTP sent to ${res.phone}!`
    );
    return res;
  };

  const verifyRoomWhatsappOtp = async (phone: string, otp: string) => {
    if (!requireOrderAccess()) {
      throw new Error('Table session is not active.');
    }
    const res = await dinerApi.verifyRoomWhatsappOtp({
      restaurantId,
      tableId,
      sessionId,
      phone,
      otp,
    });
    setVerifiedGuestPhone(res.verifiedGuestPhone);
    triggerToast(`WhatsApp verified (${res.verifiedGuestPhone})!`);
    return res.verifiedGuestPhone;
  };

  // Place Order using API
  const placeOrder = async (overrideVerifiedPhone?: string) => {
    if (!requireOrderAccess() || cart.length === 0 || isPlacingOrder) return;

    const activeGuestPhone = overrideVerifiedPhone || verifiedGuestPhone;
    if (spaceType === 'ROOM' && !activeGuestPhone) {
      triggerToast('Please verify your WhatsApp number via OTP before ordering.');
      return;
    }

    const spaceLabel = spaceType === 'ROOM' ? `Room ${tableNumber}` : `Table ${tableNumber}`;
    setIsPlacingOrder(true);

    try {
      const formattedItems = cart.map((c) => {
        const deltaPaise = Math.max(
          0,
          Math.round((c.price - c.menuItem.basePrice) * 100)
        );
        return {
          menuItemId: c.menuItem.id,
          quantity: c.quantity,
          selectedModifiers:
            deltaPaise > 0
              ? [
                  {
                    name: c.portion,
                    groupName: 'Portion',
                    priceDeltaPaise: deltaPaise,
                  },
                ]
              : [],
          specialNotes:
            [c.portion, c.spiceLevel, c.kitchenNote].filter(Boolean).join(' | ') ||
            undefined,
        };
      });

      const res = await dinerApi.placeOrder({
        restaurantId,
        tableId,
        sessionId,
        idempotencyKey: `ord-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
        items: formattedItems,
        guestDinerName: activeGuestPhone ? `${spaceLabel} (${activeGuestPhone})` : `${spaceLabel} Diner`,
      });

      const createdOrder = toPlacedOrder(res);
      setPlacedOrders((prev) => [
        createdOrder,
        ...prev.filter((existing) => existing.id !== createdOrder.id),
      ]);
      if (createdOrder.id) {
        setCurrentOrderId(createdOrder.id);
      }
      setOrderStatus(createdOrder.status);
      setCart([]);
      setIsCartOpen(false);
      triggerToast(`Order sent to kitchen for ${spaceLabel}!`);
    } catch {
      triggerToast('Could not place order. Please check your connection and try again.');
    } finally {
      setIsPlacingOrder(false);
    }
  };

  // Call Waiter API (dining tables only; hidden for hotel rooms)
  const handleCallWaiter = async () => {
    if (!requireOrderAccess() || spaceType === 'ROOM') return;
    const spaceLabel = `Table ${tableNumber}`;
    try {
      await dinerApi.sendServiceRequest({
        restaurantId,
        tableId,
        type: ServiceRequestType.CALL_WAITER,
        notes: `Call Waiter from ${spaceLabel}`,
      });
      triggerToast(`🛎️ Waiter alerted for ${spaceLabel}!`);
    } catch {
      triggerToast('Could not alert waiter right now. Please try again.');
    }
  };

  // Request Bill API
  const handleRequestBill = async () => {
    if (!requireOrderAccess()) return;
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
      triggerToast('Could not send bill request right now. Please try again.');
    }
  };

  return {
    // Active Space Metadata
    restaurantName,
    restaurantPhone,
    tableNumber,
    spaceType,
    sectionName,
    verifiedGuestPhone,
    availableTables,
    isTableSelectorOpen,
    setIsTableSelectorOpen,
    refreshTables,
    canOrder,
    browseOnly,
    isVerifyingSession,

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
    cartQuantityByItemId,
    addToCartDirect,
    addCustomizedItem,
    updateCartItemQuantity,
    incrementMenuItem,
    decrementMenuItem,
    isCartOpen,
    setIsCartOpen,
    openCart,

    // Customizer & Repeat Modals
    customizingItem,
    setCustomizingItem,
    openCustomizer,
    repeatingItem,
    setRepeatingItem,
    lastRepeatingCartEntry,
    repeatLastCustomization,
    chooseNewCustomization,

    // Order Lifecycle
    placedOrders,
    orderStatus,
    isPlacingOrder,
    sendRoomWhatsappOtp,
    verifyRoomWhatsappOtp,
    placeOrder,

    // Service Requests
    handleCallWaiter,
    handleRequestBill,

    // Notification
    toastMessage,
    triggerToast,
  };
}
