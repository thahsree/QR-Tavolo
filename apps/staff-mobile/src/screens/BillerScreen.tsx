import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Modal,
  TextInput,
  Platform,
  Image,
  Linking,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AppHeader } from '../components/common/AppHeader';
import { AddItemModal } from '../components/menu/AddItemModal';
import { AddTableModal } from '../components/tables/AddTableModal';
import { CurvedBottomNav, NavTabItem } from '../components/common/CurvedBottomNav';
import { FONTS } from '../theme/typography';
import { COLORS } from '../theme/colors';
import { staffApi, getStaffSocket } from '../services/api';
import { WsClientEvents, WsServerEvents, PaymentMethod, OrderStatus } from '@tavolo/shared-types';
import { showAlert, confirmAction } from '../utils/platformAlert';

const ACTIVE_BLUE = '#2563EB';

export interface OrderItem {
  id: string;
  orderId?: string;
  orderStatus?: string;
  placedAt?: string;
  name: string;
  category: string;
  qty: number;
  price: number;
  isVeg: boolean;
  status: 'PREPARING' | 'READY' | 'SERVED';
  notes?: string;
}

const getOrdersValue = (orders: OrderItem[]): number =>
  orders.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.qty || 0), 0);

export interface TableState {
  id: string;
  tableNumber: string;
  type: 'TABLE' | 'ROOM';
  section: string;
  status: 'VACANT' | 'DINING' | 'SERVICE_CALL';
  guests?: number;
  activeOrderTime?: string;
  customerPhone?: string;
  orders: OrderItem[];
  discountPercent?: number;
  discountAmount?: number;
  discountReason?: string;
  serviceChargeEnabled?: boolean;
}

export interface SettledBillRecord {
  id: string;
  billNumber: string;
  tableNumber: string;
  type: 'TABLE' | 'ROOM';
  settledAt: string;
  itemsCount: number;
  subtotal: number;
  discount: number;
  tax: number;
  grandTotal: number;
  paymentMode: 'CASH' | 'UPI' | 'CARD' | 'ROOM_FOLIO' | 'SPLIT';
  paymentRef?: string;
  cashReceived?: number;
  changeGiven?: number;
}

export interface PosCatalogItem {
  id: string;
  name: string;
  category: string;
  price: number;
  isVeg: boolean;
  isOutOfStock?: boolean;
  imageUri: string;
}

export interface ServiceAlertItem {
  id: string;
  tableId?: string;
  tableNumber: string;
  type: string;
  detail: string;
  time: string;
}

const formatRelativeAlertTime = (isoDate?: string): string => {
  if (!isoDate) return 'Just now';
  const diffMins = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  return `${hrs}h ago`;
};

const formatServiceRequestToAlert = (req: any): ServiceAlertItem => {
  const isRoom = req.table?.type === 'ROOM';
  const rawNum = req.table?.tableNumber || '';
  const tableLabel = rawNum
    ? isRoom
      ? rawNum.toLowerCase().startsWith('room')
        ? rawNum.toUpperCase()
        : `ROOM ${rawNum}`
      : rawNum.toLowerCase().startsWith('table') || rawNum.toLowerCase().startsWith('t-')
        ? rawNum.toUpperCase()
        : `TABLE ${rawNum}`
    : 'TABLE';

  const rawType = String(req.type || 'CALL_WAITER').toUpperCase();
  let badgeType = rawType.replace(/_/g, ' ');
  let detail = 'Guest requested steward assistance';
  if (rawType === 'WATER') {
    badgeType = 'WATER REFILL';
    detail = isRoom ? 'Room guest requested drinking water' : 'Guest requested mineral water';
  } else if (rawType === 'BILL') {
    badgeType = 'BILL REQUEST';
    detail = 'Guest requested bill & settlement';
  } else if (rawType === 'CLEANING') {
    badgeType = 'CLEAN TABLE';
    detail = 'Table cleanup assistance requested';
  } else if (rawType === 'CALL_WAITER') {
    badgeType = isRoom ? 'ROOM SERVICE' : 'CALL WAITER';
    detail = isRoom ? 'Room guest requested service desk' : 'Diner requested steward assistance';
  }

  return {
    id: req.id,
    tableId: req.tableId,
    tableNumber: tableLabel,
    type: badgeType,
    detail,
    time: formatRelativeAlertTime(req.createdAt),
  };
};

export default function BillerScreen() {
  const { user, logout, staffList, deleteStaffMember } = useAuth();
  const [activeNavTab, setActiveNavTab] = useState<'TABLES' | 'ALERTS' | 'MANUAL_POS' | 'MENU' | 'SETTINGS'>('TABLES');

  // Settings State matching Admin Dashboard
  const [autoPrintKds, setAutoPrintKds] = useState(true);

  // Filter & Search state for Floor POS Grid
  const [floorFilter, setFloorFilter] = useState<'ALL' | 'OCCUPIED' | 'VACANT'>('ALL');
  const [floorSearchQuery, setFloorSearchQuery] = useState('');

  // Service Alerts Feed (Live from API + Socket.IO, newest on top)
  const [alerts, setAlerts] = useState<ServiceAlertItem[]>([]);

  // Dining Spaces (Live Tables & Hotel Rooms from API)
  const [tables, setTables] = useState<TableState[]>([]);

  // Settled Bills Journal (Recorded during shift & completed orders)
  const [settledBills, setSettledBills] = useState<SettledBillRecord[]>([]);

  // Shift Cash Drawer State
  const [openingFloat, setOpeningFloat] = useState(0);
  const [pettyCashPayouts, setPettyCashPayouts] = useState<Array<{ id: string; reason: string; amount: number; time: string }>>([]);
  const [isCashDropModalOpen, setIsCashDropModalOpen] = useState(false);
  const [payoutReason, setPayoutReason] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [isShiftCloseModalOpen, setIsShiftCloseModalOpen] = useState(false);
  const [actualCashCounted, setActualCashCounted] = useState('');

  // Modals & Active Selections
  const [selectedTableForBill, setSelectedTableForBill] = useState<TableState | null>(null);
  const [updatingOrderKey, setUpdatingOrderKey] = useState<string | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [lastSettledBill, setLastSettledBill] = useState<SettledBillRecord | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState('');

  // Manual POS State (Live Catalog from API)
  const [menuCatalog, setMenuCatalog] = useState<PosCatalogItem[]>([]);
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [isAddTableOpen, setIsAddTableOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PosCatalogItem | null>(null);
  const [selectedMenuCategoryFilter, setSelectedMenuCategoryFilter] = useState('ALL');
  const [isManualPosOpen, setIsManualPosOpen] = useState(false);
  const [posTargetSpaceId, setPosTargetSpaceId] = useState('');
  const [posCategoryFilter, setPosCategoryFilter] = useState('All');
  const [posSearchQuery, setPosSearchQuery] = useState('');
  const [posBasket, setPosBasket] = useState<Array<{ item: PosCatalogItem; qty: number }>>([]);
  const [isTargetPickerOpen, setIsTargetPickerOpen] = useState(false);
  const [targetSpaceFilter, setTargetSpaceFilter] = useState('ALL');

  // Sync live tables/rooms & menu from database when logged in
  const refreshFloorAndRequests = useCallback(async () => {
    if (!user) return;
    try {
      const [tablesData, requestsData] = await Promise.all([
        staffApi.getTables(user.restaurantId, user.restaurantSlug),
        staffApi.getPendingServiceRequests(user.restaurantId),
      ]);

      const mappedAlerts: ServiceAlertItem[] = Array.isArray(requestsData)
        ? requestsData.map(formatServiceRequestToAlert)
        : [];
      setAlerts(mappedAlerts);

      const pendingTableIds = new Set(
        (Array.isArray(requestsData) ? requestsData : []).map((r: any) => r.tableId)
      );

      if (Array.isArray(tablesData)) {
        const mappedTables: TableState[] = tablesData.map((t: any) => {
          const isRoom = t.type === 'ROOM';
          const displayLabel = isRoom
            ? t.tableNumber.toLowerCase().startsWith('room')
              ? t.tableNumber
              : `Room ${t.tableNumber}`
            : t.tableNumber.toLowerCase().startsWith('t')
              ? t.tableNumber
              : `T-${t.tableNumber}`;

          const rawOrders: OrderItem[] = Array.isArray(t.activeSession?.items)
            ? t.activeSession.items
            : [];
          const hasBillableOrder = rawOrders.length > 0 && getOrdersValue(rawOrders) > 0;

          const hasCall = pendingTableIds.has(t.id);
          const mappedStatus: TableState['status'] = !hasBillableOrder
            ? 'VACANT'
            : hasCall && t.status !== 'VACANT'
              ? 'SERVICE_CALL'
              : t.status === 'OPEN' || t.status === 'BILL_REQUESTED'
                ? 'DINING'
                : 'VACANT';

          const elapsedLabel = t.activeSession?.startedAt
            ? formatRelativeAlertTime(t.activeSession.startedAt).replace(' ago', '')
            : 'Live';

          const guestPhone =
            t.customerPhone ||
            t.activeSession?.customerPhone ||
            t.activeSession?.verifiedGuestPhone ||
            undefined;

          return {
            id: t.id,
            tableNumber: displayLabel,
            type: isRoom ? 'ROOM' : 'TABLE',
            section: t.sectionName || 'Main Dining',
            status: mappedStatus,
            guests: mappedStatus === 'VACANT' ? undefined : t.activeSession?.guestCount || t.capacity || 2,
            activeOrderTime: mappedStatus === 'VACANT' ? undefined : elapsedLabel,
            customerPhone: isRoom && guestPhone ? String(guestPhone).trim() : undefined,
            orders: hasBillableOrder ? rawOrders : [],
          };
        });

        setTables(mappedTables);
        setPosTargetSpaceId((curr) =>
          curr && mappedTables.some((t) => t.id === curr) ? curr : mappedTables[0]?.id || ''
        );
        setSelectedTableForBill((curr) =>
          curr ? mappedTables.find((t) => t.id === curr.id) || null : null
        );
      }
    } catch {
      // Keep current state on transient network failure
    }
  }, [user?.restaurantId, user?.restaurantSlug]);

  const refreshMenuCatalog = useCallback(async () => {
    if (!user) return;
    try {
      const data = await staffApi.getMenu(user.restaurantSlug || 'wharf');
      if (data && Array.isArray(data.categories)) {
        const items: PosCatalogItem[] = [];
        data.categories.forEach((cat: any) => {
          (cat.items || []).forEach((it: any) => {
            items.push({
              id: it.id,
              name: it.name,
              category: cat.name || 'Uncategorized',
              price:
                typeof it.price === 'number'
                  ? it.price
                  : typeof it.basePrice === 'number'
                    ? it.basePrice
                    : Number(it.basePricePaise || 0) / 100,
              isVeg: Boolean(it.isVeg),
              isOutOfStock: it.isAvailable === false,
              imageUri:
                it.imageUrl ||
                'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80',
            });
          });
        });
        setMenuCatalog(items);
      }
    } catch {
      // Keep current catalog on transient failure
    }
  }, [user?.restaurantSlug]);

  // Sync live tables/rooms, pending service requests, menu, and Socket.IO events
  useEffect(() => {
    if (!user) return;
    refreshFloorAndRequests();
    refreshMenuCatalog();

    staffApi
      .getAllOrders(user.restaurantId)
      .then((orders) => {
        if (!Array.isArray(orders)) return;
        const servedRecords: SettledBillRecord[] = orders
          .filter((o: any) => String(o.status).toUpperCase() === 'SERVED')
          .map((o: any) => {
            const isRoom = o.table?.type === 'ROOM';
            const rawNum = o.table?.tableNumber || 'Table';
            return {
              id: o.id,
              billNumber: `INV-${String(o.id).slice(-6).toUpperCase()}`,
              tableNumber: isRoom ? `Room ${rawNum}` : `T-${rawNum}`,
              type: isRoom ? 'ROOM' : 'TABLE',
              settledAt: new Date(o.servedAt || o.placedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              }),
              itemsCount: (o.items || []).reduce((acc: number, it: any) => acc + (it.quantity || 1), 0),
              subtotal: Number(o.subtotalPaise || 0) / 100,
              discount: 0,
              tax: Number(o.taxPaise || 0) / 100,
              grandTotal: Number(o.totalPaise || 0) / 100,
              paymentMode: 'UPI',
            };
          });
        setSettledBills(servedRecords);
      })
      .catch(() => {});

    const socket = getStaffSocket();

    const syncRoomAndFloor = () => {
      if (user.restaurantId) {
        socket.emit(WsClientEvents.JOIN_RESTAURANT, {
          restaurantId: user.restaurantId,
          role: user.role,
        });
      }
      refreshFloorAndRequests();
    };

    const handleServiceRequestNew = (req: any) => {
      if (req?.id) {
        const formatted = formatServiceRequestToAlert(req);
        setAlerts((prev) => {
          const exists = prev.some((a) => a.id === formatted.id);
          return exists ? prev : [formatted, ...prev];
        });
      }
      refreshFloorAndRequests();
    };

    const handleServiceRequestResolved = (payload: any) => {
      if (payload?.requestId) {
        setAlerts((prev) => prev.filter((a) => a.id !== payload.requestId));
      }
      refreshFloorAndRequests();
    };

    const handleOrderChange = () => {
      refreshFloorAndRequests();
    };

    const handleAvailabilityChange = (payload: any) => {
      if (payload?.menuItemId) {
        setMenuCatalog((prev) =>
          prev.map((it) =>
            it.id === payload.menuItemId
              ? { ...it, isOutOfStock: payload.isAvailable === false }
              : it
          )
        );
      }
    };

    if (socket.connected) {
      syncRoomAndFloor();
    }
    socket.on('connect', syncRoomAndFloor);
    socket.on(WsServerEvents.SERVICE_REQUEST_NEW, handleServiceRequestNew);
    socket.on(WsServerEvents.SERVICE_REQUEST_RESOLVED, handleServiceRequestResolved);
    socket.on(WsServerEvents.NEW_ORDER, handleOrderChange);
    socket.on(WsServerEvents.ORDER_UPDATED, handleOrderChange);
    socket.on(WsServerEvents.ITEM_AVAILABILITY_CHANGED, handleAvailabilityChange);

    const pollTimer = setInterval(refreshFloorAndRequests, 5000);

    return () => {
      clearInterval(pollTimer);
      socket.off('connect', syncRoomAndFloor);
      socket.off(WsServerEvents.SERVICE_REQUEST_NEW, handleServiceRequestNew);
      socket.off(WsServerEvents.SERVICE_REQUEST_RESOLVED, handleServiceRequestResolved);
      socket.off(WsServerEvents.NEW_ORDER, handleOrderChange);
      socket.off(WsServerEvents.ORDER_UPDATED, handleOrderChange);
      socket.off(WsServerEvents.ITEM_AVAILABILITY_CHANGED, handleAvailabilityChange);
    };
  }, [user?.restaurantId, user?.restaurantSlug, user?.role, refreshFloorAndRequests, refreshMenuCatalog]);

// Derive categories dynamically like Admin Menu
const posCategoryChips = useMemo(() => {
  const list = ['All', 'Uncategorized'];
  menuCatalog.forEach((item) => {
    const c = item.category || 'Uncategorized';
    if (!list.includes(c)) {
      list.push(c);
    }
  });
  return list;
}, [menuCatalog]);

const filteredPosCatalog = useMemo(() => {
  return menuCatalog.filter((item) => {
    const matchCat =
      posCategoryFilter.toLowerCase() === 'all' ||
      item.category.toLowerCase() === posCategoryFilter.toLowerCase();
    const matchQuery =
      !posSearchQuery ||
      item.name.toLowerCase().includes(posSearchQuery.toLowerCase());
    return matchCat && matchQuery;
  });
}, [menuCatalog, posCategoryFilter, posSearchQuery]);

// Admin-style Menu Section Category Filter Chips
const menuScreenCategoryChips = useMemo(() => {
  const list = ['ALL'];
  menuCatalog.forEach((item) => {
    const c = item.category || 'Uncategorized';
    if (!list.includes(c)) {
      list.push(c);
    }
  });
  return list;
}, [menuCatalog]);

// Grouped menu categories for Admin Menu View
const groupedMenuCategories = useMemo(() => {
  let catsToShow: string[] = [];
  if (selectedMenuCategoryFilter === 'ALL') {
    const set = new Set<string>();
    menuCatalog.forEach((item) => set.add(item.category || 'Uncategorized'));
    catsToShow = Array.from(set);
  } else {
    catsToShow = [selectedMenuCategoryFilter];
  }

  return catsToShow.map((cat) => ({
    category: cat,
    items: menuCatalog.filter((item) => (item.category || 'Uncategorized') === cat),
  }));
}, [menuCatalog, selectedMenuCategoryFilter]);

  const handleAddNewMenuItem = async (
    name: string,
    price: number,
    category: string,
    isVeg: boolean,
    imageUri?: string
  ): Promise<boolean> => {
    try {
      const created = await staffApi.createMenuItem({
        restaurantId: user?.restaurantId,
        restaurantSlug: user?.restaurantSlug || 'wharf',
        name,
        price,
        categoryName: category === 'None' ? 'Uncategorized' : category,
        isVeg,
        imageUrl: imageUri,
      });
      await refreshMenuCatalog();
      setIsAddItemOpen(false);
      showAlert('Item Added', `"${created?.name || name}" saved to database menu.`);
      return true;
    } catch (err: any) {
      showAlert('Save Failed', err?.message || 'Could not save menu item. Ensure API server is running.');
      return false;
    }
  };

  const handleUpdateMenuItem = async (
    id: string,
    name: string,
    price: number,
    category: string,
    isVeg: boolean,
    imageUri?: string | null
  ): Promise<boolean> => {
    try {
      const updated = await staffApi.updateMenuItem(id, {
        name,
        price,
        categoryName: category === 'None' ? 'Uncategorized' : category,
        isVeg,
        imageUrl: imageUri ?? null,
      });
      await refreshMenuCatalog();
      setEditingItem(null);
      showAlert('Item Updated', `"${updated?.name || name}" updated in menu.`);
      return true;
    } catch (err: any) {
      showAlert('Update Failed', err?.message || 'Could not update menu item.');
      return false;
    }
  };

  const handleDeleteMenuItem = async (id: string, name: string): Promise<boolean> => {
    try {
      await staffApi.deleteMenuItem(id);
      await refreshMenuCatalog();
      setEditingItem(null);
      showAlert('Item Deleted', `"${name}" has been removed from the menu.`);
      return true;
    } catch (err: any) {
      showAlert('Delete Failed', err?.message || 'Could not delete menu item.');
      return false;
    }
  };

// Payment Form State
const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'ROOM_FOLIO' | 'SPLIT'>('CASH');
const [cashTendered, setCashTendered] = useState('');
const [cardApprovalCode, setCardApprovalCode] = useState('');
const [splitGuestsCount, setSplitGuestsCount] = useState(2);

// Helper: Calculate Bill Financials
const calculateBillTotals = (table: TableState) => {
  const subtotal = getOrdersValue(table.orders);
  const discountRate = table.discountPercent || 0;
  const discountAmt = table.discountAmount || (subtotal * discountRate) / 100;
  const taxable = Math.max(0, subtotal - discountAmt);
  const cgst = taxable * 0.025;
  const sgst = taxable * 0.025;
  const totalTaxes = cgst + sgst;
  const unroundedTotal = taxable + totalTaxes;
  const grandTotal = Math.round(unroundedTotal);
  const roundOff = grandTotal - unroundedTotal;

  return {
    subtotal,
    discountAmt,
    taxable,
    cgst,
    sgst,
    totalTaxes,
    grandTotal,
    roundOff,
  };
};

// Helper: Calculate Shift Financials
const shiftSummary = useMemo(() => {
  const cashSales = settledBills
    .filter((b) => b.paymentMode === 'CASH')
    .reduce((acc, b) => acc + b.grandTotal, 0);
  const upiSales = settledBills
    .filter((b) => b.paymentMode === 'UPI')
    .reduce((acc, b) => acc + b.grandTotal, 0);
  const cardSales = settledBills
    .filter((b) => b.paymentMode === 'CARD')
    .reduce((acc, b) => acc + b.grandTotal, 0);
  const roomSales = settledBills
    .filter((b) => b.paymentMode === 'ROOM_FOLIO')
    .reduce((acc, b) => acc + b.grandTotal, 0);
  const totalSales = cashSales + upiSales + cardSales + roomSales;
  const totalPayouts = pettyCashPayouts.reduce((acc, p) => acc + p.amount, 0);
  const expectedCashInDrawer = openingFloat + cashSales - totalPayouts;

  return {
    cashSales,
    upiSales,
    cardSales,
    roomSales,
    totalSales,
    totalPayouts,
    expectedCashInDrawer,
    totalOrdersCount: settledBills.length,
  };
}, [settledBills, pettyCashPayouts, openingFloat]);

// Filtered Tables
const filteredTables = useMemo(() => {
  const normalizedQuery = floorSearchQuery.trim().toLowerCase();
  const compactQuery = normalizedQuery.replace(/[\s-]+/g, '');

  return tables.filter((t) => {
    if (floorFilter === 'OCCUPIED' && t.status === 'VACANT') return false;
    if (floorFilter === 'VACANT' && t.status !== 'VACANT') return false;

    if (!normalizedQuery) return true;

    const tableLabelLower = t.tableNumber.toLowerCase();
    const compactLabel = tableLabelLower.replace(/[\s-]+/g, '');
    return (
      tableLabelLower.includes(normalizedQuery) ||
      (compactQuery.length > 0 && compactLabel.includes(compactQuery)) ||
      t.section.toLowerCase().includes(normalizedQuery) ||
      t.type.toLowerCase().includes(normalizedQuery)
    );
  });
}, [tables, floorFilter, floorSearchQuery]);

  // Alerts Management
  const handleAttendAlert = async (id: string, tableNumber: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    showAlert('Request Accepted', `Service request from ${tableNumber} accepted.`);
    try {
      await staffApi.resolveServiceRequest(id);
      refreshFloorAndRequests();
    } catch (err: any) {
      refreshFloorAndRequests();
      showAlert('Action Failed', err?.message || 'Could not resolve service request.');
    }
  };

  // Open Inspection Drawer for Table
  const handleOpenTableBill = (table: TableState) => {
    if (table.status === 'VACANT' || table.orders.length === 0) {
      // Direct open manual POS for vacant space
      setPosTargetSpaceId(table.id);
      setPosBasket([]);
      setIsManualPosOpen(true);
      return;
    }
    setSelectedTableForBill(table);
  };

  // Void item from active table
  const handleVoidItem = (itemId: string, itemName: string) => {
    confirmAction(
      'Void Item from Bill',
      `Remove "${itemName}" from this table bill?`,
      'Void Item',
      () => confirmVoid(itemId, 'Guest Cancelled / Kitchen Out of Stock')
    );
  };

  const confirmVoid = (itemId: string, reason: string) => {
    if (!selectedTableForBill) return;
    const updatedOrders = selectedTableForBill.orders.filter((o) => o.id !== itemId);
    const hasBillableOrder = updatedOrders.length > 0 && getOrdersValue(updatedOrders) > 0;
    const updatedTable: TableState = {
      ...selectedTableForBill,
      orders: updatedOrders,
      status: hasBillableOrder ? selectedTableForBill.status : 'VACANT',
    };

    setTables((prev) => prev.map((t) => (t.id === updatedTable.id ? updatedTable : t)));
    setSelectedTableForBill(updatedTable);
    showAlert('Item Voided', `Item removed from bill. Reason: ${reason}`);
  };

  // Mark a single kitchen order (or all unserved orders on a table) as SERVED
  const applyLocalServedState = (tableId: string, orderIds: Set<string>) => {
    const updateTableOrders = (tbl: TableState): TableState => ({
      ...tbl,
      orders: tbl.orders.map((item) =>
        item.orderId && orderIds.has(item.orderId)
          ? { ...item, status: 'SERVED', orderStatus: 'SERVED' }
          : item
      ),
    });

    setTables((prev) => prev.map((t) => (t.id === tableId ? updateTableOrders(t) : t)));
    setSelectedTableForBill((curr) =>
      curr && curr.id === tableId ? updateTableOrders(curr) : curr
    );
  };

  const handleMarkOrderServed = async (tableId: string, orderId: string) => {
    if (!orderId || updatingOrderKey) return;
    setUpdatingOrderKey(orderId);
    applyLocalServedState(tableId, new Set([orderId]));

    try {
      await staffApi.updateOrderStatus(orderId, OrderStatus.SERVED);
      await refreshFloorAndRequests();
    } catch (err: any) {
      await refreshFloorAndRequests();
      showAlert('Update Failed', err?.message || 'Could not mark order as served.');
    } finally {
      setUpdatingOrderKey(null);
    }
  };

  // Cancel an order only if kitchen has not started preparing yet (PLACED / ACCEPTED)
  const handleCancelOrder = (tableId: string, orderId: string, orderLabel: string) => {
    if (!orderId || updatingOrderKey) return;
    confirmAction(
      'Cancel Order',
      `Cancel ${orderLabel}? This will remove it from the kitchen queue and bill.`,
      'Cancel Order',
      async () => {
        setUpdatingOrderKey(orderId);
        try {
          await staffApi.updateOrderStatus(
            orderId,
            OrderStatus.CANCELLED,
            'Cancelled by biller before kitchen preparation',
          );

          const remainingOrders = (selectedTableForBill?.orders || []).filter(
            (o) => o.orderId !== orderId,
          );
          if (selectedTableForBill?.id === tableId && remainingOrders.length === 0) {
            setSelectedTableForBill(null);
          }

          await refreshFloorAndRequests();
          showAlert('Order Cancelled', `${orderLabel} has been cancelled.`);
        } catch (err: any) {
          await refreshFloorAndRequests();
          showAlert(
            'Cannot Cancel Order',
            err?.message || 'Could not cancel order. Kitchen may have already started preparing.',
          );
        } finally {
          setUpdatingOrderKey(null);
        }
      },
    );
  };

  // Apply quick discount to active bill
  const handleApplyDiscount = (percent: number, reason: string) => {
    if (!selectedTableForBill) return;
    const updatedTable: TableState = {
      ...selectedTableForBill,
      discountPercent: percent,
      discountAmount: undefined,
      discountReason: reason,
    };
    setTables((prev) => prev.map((t) => (t.id === updatedTable.id ? updatedTable : t)));
    setSelectedTableForBill(updatedTable);
  };

  // Open Payment Modal
  const handleOpenPayment = () => {
    if (!selectedTableForBill) return;
    const { grandTotal } = calculateBillTotals(selectedTableForBill);
    setPaymentMode('CASH');
    setCashTendered(grandTotal.toString());
    setCardApprovalCode('');
    setIsPaymentModalOpen(true);
  };

  // Execute Final Bill Settlement
  const handleFinalSettlement = async () => {
    if (!selectedTableForBill) return;
    const totals = calculateBillTotals(selectedTableForBill);

    let cashRec = undefined;
    let changeGiven = undefined;

    if (paymentMode === 'CASH') {
      const rec = parseFloat(cashTendered) || totals.grandTotal;
      if (rec < totals.grandTotal) {
        showAlert('Insufficient Cash', `Cash received (₹${rec}) is less than total bill (₹${totals.grandTotal}).`);
        return;
      }
      cashRec = rec;
      changeGiven = rec - totals.grandTotal;
    }

    const apiMethod =
      paymentMode === 'UPI'
        ? PaymentMethod.UPI
        : paymentMode === 'CARD'
          ? PaymentMethod.CARD
          : PaymentMethod.CASH;

    try {
      await staffApi.settleTable(selectedTableForBill.id, {
        amountPaise: Math.round(totals.grandTotal * 100),
        method: apiMethod,
      });

      const newRecord: SettledBillRecord = {
        id: `sb-${Date.now()}`,
        billNumber: `INV-${String(Date.now()).slice(-6)}`,
        tableNumber: selectedTableForBill.tableNumber,
        type: selectedTableForBill.type,
        settledAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        itemsCount: selectedTableForBill.orders.reduce((acc, o) => acc + o.qty, 0),
        subtotal: totals.subtotal,
        discount: totals.discountAmt,
        tax: totals.totalTaxes,
        grandTotal: totals.grandTotal,
        paymentMode,
        paymentRef:
          paymentMode === 'UPI'
            ? `UPI/TXN-${String(Date.now()).slice(-6)}`
            : paymentMode === 'CARD'
              ? `CARD-AUTH-${cardApprovalCode || 'POS'}`
              : paymentMode === 'ROOM_FOLIO'
                ? `Folio #RF-${selectedTableForBill.tableNumber}`
                : undefined,
        cashReceived: cashRec,
        changeGiven: changeGiven,
      };

      setSettledBills((prev) => [newRecord, ...prev]);
      setLastSettledBill(newRecord);
      setIsPaymentModalOpen(false);
      setSelectedTableForBill(null);
      setIsReceiptModalOpen(true);
      refreshFloorAndRequests();
    } catch (err: any) {
      showAlert('Settlement Failed', err?.message || 'Could not settle bill in database.');
    }
  };

  // Transfer Table Execution
  const handleExecuteTransfer = () => {
    if (!selectedTableForBill || !transferTargetId) return;
    const targetTable = tables.find((t) => t.id === transferTargetId);
    if (!targetTable) return;

    if (targetTable.status !== 'VACANT') {
      showAlert('Target Space Busy', `${targetTable.tableNumber} is currently occupied.`);
      return;
    }

    const transferredOrders = [...selectedTableForBill.orders];
    const sourceId = selectedTableForBill.id;

    setTables((prev) =>
      prev.map((t) => {
        if (t.id === sourceId) {
          return { ...t, status: 'VACANT', orders: [], guests: undefined, activeOrderTime: undefined };
        }
        if (t.id === transferTargetId) {
          const hasBillableOrder = transferredOrders.length > 0 && getOrdersValue(transferredOrders) > 0;
          return {
            ...t,
            status: hasBillableOrder ? 'DINING' : 'VACANT',
            orders: hasBillableOrder ? transferredOrders : [],
            guests: hasBillableOrder ? selectedTableForBill.guests || 2 : undefined,
            activeOrderTime: hasBillableOrder ? selectedTableForBill.activeOrderTime || 'Live' : undefined,
          };
        }
        return t;
      })
    );

    setIsTransferModalOpen(false);
    setSelectedTableForBill(null);
    showAlert('Table Transferred', `Transferred orders to ${targetTable.tableNumber}.`);
  };

  // Manual POS Operations
  const handleAddPosItem = (catalogItem: PosCatalogItem) => {
    setPosBasket((prev) => {
      const existing = prev.find((b) => b.item.id === catalogItem.id);
      if (existing) {
        return prev.map((b) => (b.item.id === catalogItem.id ? { ...b, qty: b.qty + 1 } : b));
      }
      return [...prev, { item: catalogItem, qty: 1 }];
    });
  };

  const handleUpdatePosQty = (itemId: string, delta: number) => {
    setPosBasket((prev) =>
      prev
        .map((b) => (b.item.id === itemId ? { ...b, qty: b.qty + delta } : b))
        .filter((b) => b.qty > 0)
    );
  };

  const posBasketSubtotal = useMemo(() => {
    return posBasket.reduce((acc, b) => acc + b.item.price * b.qty, 0);
  }, [posBasket]);

  // Send to Kitchen (persisted to PostgreSQL + broadcast via Socket.IO)
  const handleSendToKitchen = async () => {
    if (posBasket.length === 0) {
      showAlert('Empty Order', 'Please select at least one dish to send to the kitchen.');
      return;
    }

    const targetSpace = tables.find((t) => t.id === posTargetSpaceId) || tables[0];
    if (!targetSpace) {
      showAlert('Select Space', 'Please add or select a dining table or room first.');
      return;
    }

    try {
      await staffApi.createPosOrder({
        restaurantId: user?.restaurantId,
        tableId: targetSpace.id,
        items: posBasket.map((b) => ({
          menuItemId: b.item.id,
          quantity: b.qty,
        })),
      });
      await refreshFloorAndRequests();
      setIsManualPosOpen(false);
      setPosBasket([]);
      showAlert('Order Sent 🛎️', `Order sent to kitchen for ${targetSpace.tableNumber}.`);
    } catch (err: any) {
      showAlert('Order Failed', err?.message || 'Could not send POS order to kitchen.');
    }
  };

  // Generate Bill directly
  const handleGenerateBill = async () => {
    if (posBasket.length === 0) {
      showAlert('Empty Order', 'Please select at least one dish before generating bill.');
      return;
    }

    const targetSpace = tables.find((t) => t.id === posTargetSpaceId) || tables[0];
    if (!targetSpace) return;

    try {
      await staffApi.createPosOrder({
        restaurantId: user?.restaurantId,
        tableId: targetSpace.id,
        items: posBasket.map((b) => ({
          menuItemId: b.item.id,
          quantity: b.qty,
        })),
      });
      await refreshFloorAndRequests();
      setIsManualPosOpen(false);
      setPosBasket([]);
    } catch (err: any) {
      showAlert('Bill Failed', err?.message || 'Could not generate bill.');
    }
  };

  // Petty Cash Drop Entry
  const handleAddPettyCash = () => {
    const amt = parseFloat(payoutAmount);
    if (!amt || !payoutReason.trim()) {
      showAlert('Invalid Entry', 'Enter payout reason and valid amount.');
      return;
    }
    setPettyCashPayouts((prev) => [
      { id: `pc-${Date.now()}`, reason: payoutReason.trim(), amount: amt, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
      ...prev,
    ]);
    setPayoutReason('');
    setPayoutAmount('');
    setIsCashDropModalOpen(false);
  };

  // Add Dining Table or Room directly from Biller Home Page
  const handleCreateTable = async (
    type: 'TABLE' | 'ROOM',
    num: string,
    sectionOrFloor: string,
    capacity?: number,
    floorNumber?: string
  ) => {
    const isRoom = type === 'ROOM';
    try {
      await staffApi.createTable({
        restaurantId: user?.restaurantId,
        restaurantSlug: user?.restaurantSlug || 'wharf',
        type,
        tableNumber: num,
        sectionName: sectionOrFloor,
        capacity: isRoom ? 2 : (capacity || 4),
        floorNumber: isRoom ? (floorNumber || '1') : undefined,
      });
      await refreshFloorAndRequests();
      showAlert(
        isRoom ? 'Room Created' : 'Table Created',
        isRoom
          ? `Room ${num} on ${sectionOrFloor} saved and ready on floor POS.`
          : `Table ${num} in ${sectionOrFloor} saved and ready on floor POS.`
      );
    } catch (err: any) {
      showAlert('Create Failed', err?.message || 'Could not create table or room.');
      throw err;
    }
  };

              if (!user) return null;

              // Bottom Navigation tabs with elevated center "+" button for Manual POS
              const navTabs: NavTabItem[] = [
                { key: 'TABLES', label: 'Tables', iconType: 'home' },
                { key: 'ALERTS', label: 'Alerts', iconType: 'alerts', badge: alerts.length },
                { key: 'MANUAL_POS', label: '', iconType: 'plus', isCenter: true },
                { key: 'MENU', label: 'Menu', iconType: 'menu' },
                { key: 'SETTINGS', label: 'Settings', iconType: 'settings' },
              ];

              return (
                <SafeAreaView style={styles.safeArea}>
                  <AppHeader
                    restaurantName={user.restaurantName}
                    outletLocation={user.outletLocation}
                    userName={user.name}
                    role={user.role}
                    onLogout={logout}
                  />

                  <ScrollView style={styles.content} contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
                    {/* ================= VIEW 1: FLOOR POS & TABLES ================= */}
                    {activeNavTab === 'TABLES' && (
                      <View>
                        {/* Service Requests Banner */}
                        {alerts.length > 0 && (
                          <View style={styles.alertsContainer}>
                            <View style={styles.alertHeaderRow}>
                              <Text style={styles.alertSectionTitle}>SERVICE REQUESTS ({alerts.length})</Text>
                              {alerts.length > 3 && (
                                <TouchableOpacity
                                  onPress={() => setActiveNavTab('ALERTS')}
                                  activeOpacity={0.7}
                                  style={styles.viewMoreHeaderBtn}
                                >
                                  <Text style={styles.viewMoreHeaderBtnText}>View More ({alerts.length - 3}) ›</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                            {alerts.slice(0, 3).map((al) => (
                              <View key={al.id} style={styles.alertCard}>
                                <View style={styles.alertLeft}>
                                  <View style={styles.alertBadge}>
                                    <Text style={styles.alertBadgeText}>{al.type}</Text>
                                  </View>
                                  <Text style={styles.alertTable}>{al.tableNumber}</Text>
                                  <Text style={styles.alertDetail}>{al.detail}</Text>
                                </View>
                                <TouchableOpacity
                                  style={styles.attendBtn}
                                  onPress={() => handleAttendAlert(al.id, al.tableNumber)}
                                  activeOpacity={0.7}
                                >
                                  <Text style={styles.attendBtnText}>ACCEPT</Text>
                                </TouchableOpacity>
                              </View>
                            ))}
                            {alerts.length > 3 && (
                              <TouchableOpacity
                                style={styles.viewMoreFooterBtn}
                                onPress={() => setActiveNavTab('ALERTS')}
                                activeOpacity={0.7}
                              >
                                <Text style={styles.viewMoreFooterBtnText}>
                                  View All {alerts.length} Service Requests ›
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>
                        )}

                        {/* Floor POS Filter & Header */}
                        <View style={styles.floorHeader}>
                          <View style={styles.floorHeaderTitleRow}>
                            <Text style={styles.floorTitle}>FLOOR POS</Text>
                            <TouchableOpacity
                              style={styles.quickPunchBtn}
                              onPress={() => setIsAddTableOpen(true)}
                              activeOpacity={0.8}
                            >
                              <Text style={styles.quickPunchBtnText}>+ ADD TABLE</Text>
                            </TouchableOpacity>
                          </View>

                          <Text style={styles.floorSubtitle}>Tap occupied space to inspect bill or tap + on bottom bar to punch new order.</Text>

                          {/* Search Table or Room */}
                          <View style={styles.floorSearchBox}>
                            <TextInput
                              style={styles.floorSearchInput}
                              placeholder="Search table, room, or section..."
                              placeholderTextColor="#9CA3AF"
                              value={floorSearchQuery}
                              onChangeText={setFloorSearchQuery}
                              autoCapitalize="none"
                              autoCorrect={false}
                              returnKeyType="search"
                            />
                            {floorSearchQuery.length > 0 && (
                              <TouchableOpacity
                                style={styles.floorSearchClearBtn}
                                onPress={() => setFloorSearchQuery('')}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              >
                                <Text style={styles.floorSearchClearText}>✕</Text>
                              </TouchableOpacity>
                            )}
                          </View>

                          {/* Status Filters */}
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
                            {[
                              { key: 'ALL', label: `ALL (${tables.length})` },
                              { key: 'OCCUPIED', label: `DINING (${tables.filter((t) => t.status !== 'VACANT').length})` },
                              { key: 'VACANT', label: `VACANT (${tables.filter((t) => t.status === 'VACANT').length})` },
                            ].map((f) => (
                              <TouchableOpacity
                                key={f.key}
                                style={[styles.filterChip, floorFilter === f.key && styles.filterChipActive]}
                                onPress={() => setFloorFilter(f.key as any)}
                              >
                                <Text style={[styles.filterChipText, floorFilter === f.key && styles.filterChipTextActive]}>{f.label}</Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>

                        {/* Table & Room Cards Grid */}
                        <View style={styles.tableGrid}>
                          {filteredTables.map((table) => {
                            const isVacant = table.status === 'VACANT';
                            const isCalling = table.status === 'SERVICE_CALL';
                            const { grandTotal } = calculateBillTotals(table);

                            return (
                              <TouchableOpacity
                                key={table.id}
                                style={[
                                  styles.tableCard,
                                  isVacant && styles.tableCardVacant,
                                  !isVacant && styles.tableCardDining,
                                  isCalling && styles.tableCardCalling,
                                ]}
                                onPress={() => handleOpenTableBill(table)}
                                activeOpacity={0.7}
                              >
                                <View style={styles.tableCardHeader}>
                                  <View>
                                    <Text style={[styles.tableNumberText, isVacant && styles.textMuted]}>{table.tableNumber}</Text>
                                    <Text style={styles.tableSectionText}>{table.section}</Text>
                                  </View>
                                  <View
                                    style={[
                                      styles.statusPill,
                                      isVacant && styles.statusPillVacant,
                                      isCalling && styles.statusPillCalling,
                                      !isVacant && !isCalling && styles.statusPillDining,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.statusPillText,
                                        isVacant && styles.statusPillTextVacant,
                                      ]}
                                    >
                                      {table.status.replace('_', ' ')}
                                    </Text>
                                  </View>
                                </View>

                                {!isVacant ? (
                                  <View style={styles.tableCardBody}>
                                    <Text style={styles.tableAmount}>₹{grandTotal.toFixed(2)}</Text>
                                    <Text style={styles.tableGuests}>
                                      {table.orders.length} items • {table.guests} Guests • {table.activeOrderTime}
                                    </Text>

                                    {/* Room Guest Mobile Badge */}
                                    {table.type === 'ROOM' && !!table.customerPhone && (
                                      <View style={styles.cardRoomGuestBox}>
                                        <Text style={styles.cardRoomGuestIcon}>📱</Text>
                                        <Text style={styles.cardRoomGuestText} numberOfLines={1}>
                                          Guest: {table.customerPhone}
                                        </Text>
                                      </View>
                                    )}

                                    {/* Kitchen Update Progress on Table Card */}
                                    {table.orders.length > 0 && (
                                      <View style={styles.cardKitchenBox}>
                                        <View style={styles.cardKitchenHeader}>
                                          <Text style={styles.cardKitchenTitle}>KITCHEN ORDER STATUS</Text>
                                        </View>
                                        <View style={styles.cardKitchenList}>
                                          {table.orders.slice(0, 2).map((item) => (
                                            <View key={item.id} style={styles.cardKitchenItemRow}>
                                              <Text style={styles.cardKitchenItemName} numberOfLines={1}>
                                                {item.qty}x {item.name}
                                              </Text>
                                              <View
                                                style={[
                                                  styles.cardKitchenStatusBadge,
                                                  item.status === 'PREPARING' && styles.badgePreparing,
                                                  item.status === 'READY' && styles.badgeReady,
                                                  item.status === 'SERVED' && styles.badgeServed,
                                                ]}
                                              >
                                                <Text
                                                  style={[
                                                    styles.cardKitchenStatusText,
                                                    item.status === 'PREPARING' && styles.badgePreparingText,
                                                    item.status === 'READY' && styles.badgeReadyText,
                                                    item.status === 'SERVED' && styles.badgeServedText,
                                                  ]}
                                                >
                                                  {item.status}
                                                </Text>
                                              </View>
                                            </View>
                                          ))}
                                          {table.orders.length > 2 && (
                                            <Text style={styles.cardKitchenMoreText}>
                                              +{table.orders.length - 2} more item{table.orders.length - 2 > 1 ? 's' : ''} in kitchen
                                            </Text>
                                          )}
                                        </View>
                                      </View>
                                    )}

                                    <View style={styles.settleActionBtn}>
                                      <Text style={styles.settleActionText}>INSPECT BILL</Text>
                                    </View>
                                  </View>
                                ) : (
                                  <View style={styles.tableCardBodyEmpty}>
                                    <Text style={styles.vacantLabel}>VACANT</Text>
                                    <Text style={styles.punchHintText}>Tap to punch manual POS</Text>
                                  </View>
                                )}
                              </TouchableOpacity>
                            );
                          })}
                          {filteredTables.length === 0 && (
                            <View style={styles.floorEmptySearchCard}>
                              <Text style={styles.emptyTitle}>No Matching Tables or Rooms</Text>
                              <Text style={styles.emptySubtitle}>
                                {floorSearchQuery.trim()
                                  ? `No space found matching "${floorSearchQuery.trim()}".`
                                  : 'No spaces match the selected status filter.'}
                              </Text>
                              {(floorSearchQuery.trim().length > 0 || floorFilter !== 'ALL') && (
                                <TouchableOpacity
                                  style={styles.floorEmptyResetBtn}
                                  onPress={() => {
                                    setFloorSearchQuery('');
                                    setFloorFilter('ALL');
                                  }}
                                >
                                  <Text style={styles.floorEmptyResetText}>Reset Filters</Text>
                                </TouchableOpacity>
                              )}
                            </View>
                          )}
                        </View>
                      </View>
                    )}

                    {/* ================= VIEW 2: ALERTS TAB ================= */}
                    {activeNavTab === 'ALERTS' && (
                      <View>
                        <View style={styles.floorHeader}>
                          <Text style={styles.floorTitle}>SERVICE REQUESTS</Text>
                          <Text style={styles.floorSubtitle}>Live calls from diner table QR codes</Text>
                        </View>
                        {alerts.length === 0 ? (
                          <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>All Service Requests Clear</Text>
                            <Text style={styles.emptySubtitle}>No guests waiting for service or bills.</Text>
                          </View>
                        ) : (
                          <View style={{ gap: 10 }}>
                            {alerts.map((al) => (
                              <View key={al.id} style={styles.alertCardFull}>
                                <View style={styles.alertCardFullHeader}>
                                  <View style={styles.alertBadge}>
                                    <Text style={styles.alertBadgeText}>{al.type}</Text>
                                  </View>
                                  <Text style={styles.alertTimeText}>{al.time}</Text>
                                </View>
                                <Text style={styles.alertCardFullTable}>{al.tableNumber}</Text>
                                <Text style={styles.alertCardFullDetail}>{al.detail}</Text>
                                <TouchableOpacity
                                  style={styles.attendBtnFull}
                                  onPress={() => handleAttendAlert(al.id, al.tableNumber)}
                                  activeOpacity={0.8}
                                >
                                  <Text style={styles.attendBtnText}>ACCEPT</Text>
                                </TouchableOpacity>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    )}

                    {/* ================= VIEW 3: MENU SECTION (MATCHING ADMIN DASHBOARD) ================= */}
                    {activeNavTab === 'MENU' && (
                      <View style={styles.simpleMenuView}>
                        {/* 1. Header Row with Title + Add Menu Item CTA */}
                        <View style={styles.menuHeaderRow}>
                          <Text style={styles.menuScreenTitle}>Menu Item</Text>
                          <TouchableOpacity
                            style={styles.addMenuHeaderBtn}
                            onPress={() => {
                              setEditingItem(null);
                              setIsAddItemOpen(true);
                            }}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.addMenuHeaderBtnText}>+ Add Menu Item</Text>
                          </TouchableOpacity>
                        </View>

                        {/* 2. Horizontal Category Filter Chips */}
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.categoryChipsScroll}
                        >
                          {menuScreenCategoryChips.map((catKey) => {
                            const isSelected = selectedMenuCategoryFilter === catKey;
                            return (
                              <TouchableOpacity
                                key={catKey}
                                style={[
                                  styles.adminCategoryChip,
                                  isSelected && styles.adminCategoryChipActive,
                                ]}
                                onPress={() => setSelectedMenuCategoryFilter(catKey)}
                                activeOpacity={0.7}
                              >
                                <Text
                                  style={[
                                    styles.adminCategoryChipText,
                                    isSelected && styles.adminCategoryChipTextActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {catKey.toUpperCase()}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>

                        {/* 3. Grouped Category List */}
                        <View style={styles.categoryGroupsList}>
                          {groupedMenuCategories.map(({ category, items }) => (
                            <View key={category} style={styles.categoryGroupBlock}>
                              {/* Category Header Row with Chevron */}
                              <View style={styles.categoryHeaderRow}>
                                <Text style={styles.categoryHeaderTitle}>{category}</Text>
                                <Text style={styles.categoryHeaderChevron}>›</Text>
                              </View>

                              {/* Dish Items under this category */}
                              {items.length > 0 && (
                                <View style={styles.categoryItemsCard}>
                                  {items.map((item, idx) => (
                                    <TouchableOpacity
                                      key={item.id}
                                      style={[
                                        styles.simpleMenuItemRow,
                                        idx === items.length - 1 && styles.simpleMenuItemRowLast,
                                      ]}
                                      onPress={() => {
                                        setEditingItem(item);
                                        setIsAddItemOpen(true);
                                      }}
                                      activeOpacity={0.7}
                                    >
                                      {/* Left Column: Dish Name and Formatted Price */}
                                      <View style={styles.simpleMenuItemInfo}>
                                        <Text style={styles.simpleMenuItemName}>{item.name}</Text>
                                        <Text style={styles.simpleMenuItemPrice}>
                                          ₹{Number(item.price).toFixed(1)}
                                        </Text>
                                      </View>

                                      {/* Right Column: Dish Photo Thumbnail / Placeholder */}
                                      <View style={styles.simpleItemImageFrame}>
                                        <Image
                                          source={{
                                            uri:
                                              item.imageUri ||
                                              'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200&q=80',
                                          }}
                                          style={styles.simpleItemImage}
                                          resizeMode="cover"
                                        />
                                      </View>
                                    </TouchableOpacity>
                                  ))}
                                </View>
                              )}
                            </View>
                          ))}
                        </View>
                      </View>
                    )}

                    {/* ================= VIEW 4: SETTINGS PAGE ================= */}
                    {activeNavTab === 'SETTINGS' && (
                      <View style={styles.settingsViewBlock}>
                        <View style={styles.settingsHeaderRow}>
                          <Text style={styles.settingsScreenTitle}>Settings</Text>
                        </View>

                        {/* 1. Profile Section */}
                        <View style={styles.settingsGroup}>
                          <Text style={styles.groupTitle}>RESTAURANT PROFILE</Text>
                          <View style={styles.settingsCard}>
                            <View style={styles.settingRow}>
                              <Text style={styles.settingKey}>RESTAURANT NAME</Text>
                              <Text style={styles.settingVal}>{user.restaurantName}</Text>
                            </View>
                            <View style={styles.settingRow}>
                              <Text style={styles.settingKey}>REGISTERED MOBILE</Text>
                              <Text style={styles.settingVal}>{user.phone}</Text>
                            </View>
                            <View style={styles.settingRow}>
                              <Text style={styles.settingKey}>OPERATIONAL ROLE</Text>
                              <Text style={[styles.settingVal, { color: '#2563EB' }]}>BILLER / CASHIER</Text>
                            </View>
                            <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                              <Text style={styles.settingKey}>OUTLET LOCATION</Text>
                              <Text style={styles.settingVal}>{user.outletLocation || user.restaurantName}</Text>
                            </View>
                          </View>
                        </View>

                        {/* 2. Printer Section */}
                        <View style={styles.settingsGroup}>
                          <Text style={styles.groupTitle}>RECEIPT & KOT PRINTER</Text>
                          <View style={styles.settingsCard}>
                            <View style={styles.settingRow}>
                              <View>
                                <Text style={styles.settingKey}>80MM THERMAL PRINTER</Text>
                                <Text style={styles.printerStatus}>Ready • Network ESC/POS</Text>
                              </View>
                              <TouchableOpacity
                                style={styles.printerTestBtn}
                                onPress={() => showAlert('Test Receipt', 'Test receipt sent to billing thermal printer.')}
                                activeOpacity={0.7}
                              >
                                <Text style={styles.printerTestText}>TEST PRINT</Text>
                              </TouchableOpacity>
                            </View>

                            <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                              <View>
                                <Text style={styles.settingKey}>AUTO-PRINT ON KITCHEN ORDER</Text>
                                <Text style={styles.printerStatus}>Print physical ticket when diner submits order</Text>
                              </View>
                              <TouchableOpacity
                                style={[styles.toggleBtn, autoPrintKds ? styles.toggleOn : styles.toggleOff]}
                                onPress={() => setAutoPrintKds(!autoPrintKds)}
                                activeOpacity={0.7}
                              >
                                <Text style={[styles.toggleText, autoPrintKds ? styles.toggleTextOn : styles.toggleTextOff]}>
                                  {autoPrintKds ? 'ENABLED' : 'DISABLED'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        </View>

                        {/* 3. Support Section */}
                        <View style={styles.settingsGroup}>
                          <Text style={styles.groupTitle}>CUSTOMER SUPPORT & HELP</Text>
                          <View style={styles.settingsCard}>
                            <View style={styles.settingRow}>
                              <Text style={styles.settingKey}>WHATSAPP HELPDESK</Text>
                              <Text style={styles.settingVal}>+91 98200 99999</Text>
                            </View>
                            <View style={styles.settingRow}>
                              <Text style={styles.settingKey}>EMAIL SUPPORT</Text>
                              <Text style={styles.settingVal}>support@tavolo.app</Text>
                            </View>
                            <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                              <Text style={styles.settingKey}>APP VERSION</Text>
                              <Text style={styles.settingVal}>Tavolo Partner v2.4.0</Text>
                            </View>
                          </View>
                        </View>

                        {/* 4. Logout Action */}
                        <View style={styles.logoutSection}>
                          <TouchableOpacity
                            style={styles.logoutFullBtn}
                            onPress={() => {
                              confirmAction(
                                'Confirm Logout',
                                'Are you sure you want to log out of your account?',
                                'Log Out',
                                logout
                              );
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.logoutFullBtnText}>Log Out</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}
                  </ScrollView>

                  {/* ======================================================================== */}
                  {/* MODAL 1: ADD ORDER / MANUAL POS SCREEN (Matches Uploaded Reference UI)    */}
                  {/* ======================================================================== */}
                  <Modal visible={isManualPosOpen} animationType="slide" presentationStyle="fullScreen">
                    <SafeAreaView style={styles.addOrderFullScreen}>
                      {/* 1. Header: Back Chevron, "Add Order", Target Table Dropdown underneath */}
                      <View style={styles.addOrderHeader}>
                        <TouchableOpacity
                          style={styles.addOrderBackBtn}
                          onPress={() => setIsManualPosOpen(false)}
                          activeOpacity={0.7}
                          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        >
                          <View style={styles.addOrderBackChevronBox}>
                            <View style={styles.addOrderBackChevron} />
                          </View>
                        </TouchableOpacity>

                        <View style={styles.addOrderTitleContainer}>
                          <Text style={styles.addOrderTitleText}>Add Order</Text>
                        </View>
                      </View>

                      {/* 2. Search Bar without mic or search icon */}
                      <View style={styles.addOrderSearchRow}>
                        <View style={styles.addOrderSearchBox}>
                          <TextInput
                            style={styles.addOrderSearchInput}
                            placeholder="Search"
                            placeholderTextColor="#9CA3AF"
                            value={posSearchQuery}
                            onChangeText={setPosSearchQuery}
                          />
                        </View>
                      </View>

                      {/* 3. Category Selection Chips (Same as menu sorting on admin) */}
                      <View style={styles.addOrderCategoryWrapper}>
                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.addOrderCategoryScroll}
                        >
                          {posCategoryChips.map((catKey) => {
                            const isSelected = posCategoryFilter.toLowerCase() === catKey.toLowerCase();
                            return (
                              <TouchableOpacity
                                key={catKey}
                                style={[
                                  styles.addOrderCategoryChip,
                                  isSelected && styles.addOrderCategoryChipActive,
                                ]}
                                onPress={() => setPosCategoryFilter(catKey)}
                                activeOpacity={0.7}
                              >
                                <Text
                                  style={[
                                    styles.addOrderCategoryChipText,
                                    isSelected && styles.addOrderCategoryChipTextActive,
                                  ]}
                                  numberOfLines={1}
                                >
                                  {catKey}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>

                      {/* 4. Dishes 3-Column Grid (Image with overlay price and overlay plus button) */}
                      <ScrollView
                        style={styles.addOrderGridScroll}
                        contentContainerStyle={styles.addOrderGridContainer}
                        showsVerticalScrollIndicator={false}
                      >
                        {filteredPosCatalog.map((item) => {
                          const inBasket = posBasket.find((b) => b.item.id === item.id);
                          const isOut = !!item.isOutOfStock;

                          return (
                            <View key={item.id} style={styles.addOrderCard}>
                              {/* Image with Overlays */}
                              <View style={styles.addOrderImageWrapper}>
                                <Image
                                  source={{ uri: item.imageUri }}
                                  style={styles.addOrderImage}
                                  resizeMode="cover"
                                />

                                {/* Price Tag Overlay (Top-Right) */}
                                <View style={styles.addOrderPriceBadge}>
                                  <Text style={styles.addOrderPriceText}>₹{item.price}</Text>
                                </View>

                                {/* Plus Button Overlay (Bottom-Right) */}
                                <TouchableOpacity
                                  style={[
                                    styles.addOrderPlusBtn,
                                    inBasket && styles.addOrderPlusBtnActive,
                                    isOut && styles.addOrderPlusBtnDisabled,
                                  ]}
                                  onPress={() => {
                                    if (isOut) {
                                      showAlert('Out of Stock', `${item.name} is currently out of stock.`);
                                      return;
                                    }
                                    handleAddPosItem(item);
                                  }}
                                  activeOpacity={0.8}
                                >
                                  {inBasket ? (
                                    <Text style={styles.addOrderPlusTextActive}>{inBasket.qty}</Text>
                                  ) : (
                                    <Text style={styles.addOrderPlusText}>+</Text>
                                  )}
                                </TouchableOpacity>
                              </View>

                              {/* Dish Name */}
                              <Text style={styles.addOrderDishName} numberOfLines={2}>
                                {item.name}
                              </Text>

                              {/* Out of Stock Label */}
                              {isOut && (
                                <Text style={styles.addOrderOutOfStockText}>Out of Stock</Text>
                              )}
                            </View>
                          );
                        })}
                      </ScrollView>

                      {/* 5. Floating Summary Bar (Appears when items are in basket) */}
                      {posBasket.length > 0 && (
                        <View style={styles.addOrderFloatingSummary}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.addOrderSummaryCount}>
                              🛒 {posBasket.reduce((a, b) => a + b.qty, 0)} Items Selected
                            </Text>
                            <Text style={styles.addOrderSummaryTotal}>
                              • ₹{posBasketSubtotal.toFixed(2)}
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={() => setPosBasket([])}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Text style={styles.addOrderClearBtnText}>Clear</Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* 6. Bottom Action Buttons: Left: Table Selection (white button), Right: Send to Kitchen (blue button) */}
                      <View style={styles.addOrderBottomBar}>
                        {/* Left (White Button): Table Selection */}
                        {(() => {
                          const activeSpace = tables.find((t) => t.id === posTargetSpaceId) || tables[0];
                          const isVacant = activeSpace?.status === 'VACANT';
                          const isDining = activeSpace?.status === 'DINING';

                          return (
                            <TouchableOpacity
                              style={styles.addOrderTableSelectBtn}
                              onPress={() => {
                                setTargetSpaceFilter('ALL');
                                setIsTargetPickerOpen(true);
                              }}
                              activeOpacity={0.8}
                            >
                              <View style={styles.addOrderTableSelectInner}>
                                <View
                                  style={[
                                    styles.dropdownStatusDot,
                                    isVacant && styles.statusDotVacant,
                                    isDining && styles.statusDotDining,
                                  ]}
                                />
                                <Text style={styles.addOrderTableSelectText} numberOfLines={1}>
                                  {activeSpace ? `${activeSpace.type === 'ROOM' ? 'Room ' : 'Table '}${activeSpace.tableNumber}` : 'Select Space'}
                                </Text>
                                <Text style={styles.addOrderTableSelectArrow}>▾</Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })()}

                        {/* Right (Blue Button): Send to Kitchen */}
                        <TouchableOpacity
                          style={styles.addOrderSendKitchenBlueBtn}
                          onPress={handleSendToKitchen}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.addOrderSendKitchenBlueText}>Send to Kitchen</Text>
                        </TouchableOpacity>
                      </View>
                    </SafeAreaView>

                    {/* ======================================================================== */}
                    {/* MODAL: PREMIUM DINING SPACE SELECTION SHEET (STANDARDIZED HOSPITALITY UI)*/}
                    {/* ======================================================================== */}
                    <Modal visible={isTargetPickerOpen} transparent animationType="slide">
                      <View style={styles.targetSheetOverlay}>
                        <TouchableOpacity
                          style={styles.targetSheetBackdrop}
                          activeOpacity={1}
                          onPress={() => setIsTargetPickerOpen(false)}
                        />
                        <View style={styles.targetSheetContainer}>
                          {/* Handle Bar */}
                          <View style={styles.sheetHandleBar} />

                          {/* Sheet Header */}
                          <View style={styles.targetSheetHeader}>
                            <View>
                              <Text style={styles.targetSheetTitle}>Select Dining Space</Text>
                              <Text style={styles.targetSheetSub}>
                                Choose table or room to assign order items
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={styles.targetSheetCloseBtn}
                              onPress={() => setIsTargetPickerOpen(false)}
                              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                              <Text style={styles.targetSheetCloseIcon}>✕</Text>
                            </TouchableOpacity>
                          </View>

                          {/* Filter Chips Scroll */}
                          <View style={styles.targetFilterWrapper}>
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              contentContainerStyle={styles.targetFilterScroll}
                            >
                              {[
                                { key: 'ALL', label: `All (${tables.length})` },
                                { key: 'VACANT', label: `Available (${tables.filter((t) => t.status === 'VACANT').length})` },
                                { key: 'ROOMS', label: `Rooms (${tables.filter((t) => t.type === 'ROOM').length})` },
                                ...Array.from(
                                  new Set(tables.filter((t) => t.type !== 'ROOM' && t.section).map((t) => t.section))
                                ).map((sec) => ({
                                  key: `SEC:${sec}`,
                                  label: `${sec} (${tables.filter((t) => t.section === sec).length})`,
                                })),
                              ].map((filter) => {
                                const isActive = targetSpaceFilter === filter.key;
                                return (
                                  <TouchableOpacity
                                    key={filter.key}
                                    style={[
                                      styles.targetFilterChip,
                                      isActive && styles.targetFilterChipActive,
                                    ]}
                                    onPress={() => setTargetSpaceFilter(filter.key)}
                                    activeOpacity={0.7}
                                  >
                                    <Text
                                      style={[
                                        styles.targetFilterChipText,
                                        isActive && styles.targetFilterChipTextActive,
                                      ]}
                                    >
                                      {filter.label}
                                    </Text>
                                  </TouchableOpacity>
                                );
                              })}
                            </ScrollView>
                          </View>

                          {/* Space Cards Grid */}
                          <ScrollView
                            style={styles.targetGridScroll}
                            contentContainerStyle={styles.targetGridContainer}
                            showsVerticalScrollIndicator={false}
                          >
                            {tables
                              .filter((t) => {
                                if (targetSpaceFilter === 'VACANT') return t.status === 'VACANT';
                                if (targetSpaceFilter === 'ROOMS') return t.type === 'ROOM';
                                if (targetSpaceFilter.startsWith('SEC:')) return t.section === targetSpaceFilter.slice(4);
                                return true;
                              })
                              .map((t) => {
                                const isSelected = posTargetSpaceId === t.id;
                                const isVacant = t.status === 'VACANT';
                                const isDining = t.status === 'DINING';
                                const isCalling = t.status === 'SERVICE_CALL';

                                return (
                                  <TouchableOpacity
                                    key={t.id}
                                    style={[
                                      styles.spaceTile,
                                      isSelected && styles.spaceTileSelected,
                                    ]}
                                    onPress={() => {
                                      setPosTargetSpaceId(t.id);
                                      setIsTargetPickerOpen(false);
                                    }}
                                    activeOpacity={0.7}
                                  >
                                    {/* Tile Header: Space Title + Selection Indicator */}
                                    <View style={styles.spaceTileHeader}>
                                      <Text style={[styles.spaceTileNumber, isSelected && styles.spaceTileNumberSelected]}>
                                        {t.tableNumber}
                                      </Text>
                                      {isSelected ? (
                                        <View style={styles.spaceTileRadioActive}>
                                          <Text style={styles.spaceTileCheck}>✓</Text>
                                        </View>
                                      ) : (
                                        <View style={styles.spaceTileRadioInactive} />
                                      )}
                                    </View>

                                    {/* Space Type & Section */}
                                    <Text style={styles.spaceTileSection}>
                                      {t.type === 'ROOM' ? 'Guest Room' : 'Table'} • {t.section}
                                    </Text>

                                    {/* Tile Footer: Live Status Tag & Info */}
                                    <View style={styles.spaceTileFooter}>
                                      <View
                                        style={[
                                          styles.spaceTileTag,
                                          isVacant && styles.spaceTileTagVacant,
                                          isDining && styles.spaceTileTagDining,
                                          isCalling && styles.spaceTileTagCalling,
                                        ]}
                                      >
                                        <View
                                          style={[
                                            styles.spaceTileDot,
                                            isVacant && styles.statusDotVacant,
                                            isDining && styles.statusDotDining,
                                            isCalling && styles.statusDotCalling,
                                          ]}
                                        />
                                        <Text
                                          style={[
                                            styles.spaceTileTagText,
                                            isVacant && styles.spaceTileTagTextVacant,
                                            isDining && styles.spaceTileTagTextDining,
                                            isCalling && styles.spaceTileTagTextCalling,
                                          ]}
                                        >
                                          {isVacant
                                            ? 'Available'
                                            : isCalling
                                              ? 'Calling'
                                              : `${t.guests || 2} Guests`}
                                        </Text>
                                      </View>

                                      {!isVacant && t.activeOrderTime && (
                                        <Text style={styles.spaceTileTime}>{t.activeOrderTime}</Text>
                                      )}
                                    </View>
                                  </TouchableOpacity>
                                );
                              })}
                          </ScrollView>
                        </View>
                      </View>
                    </Modal>
                  </Modal>

                  {/* ======================================================================== */}
                  {/* MODAL 2: ITEMIZED BILL INSPECTION DRAWER                                 */}
                  {/* ======================================================================== */}
                  <Modal visible={selectedTableForBill !== null} animationType="slide" transparent>
                    <View style={styles.drawerOverlay}>
                      <View style={styles.drawerContainer}>
                        {selectedTableForBill && (() => {
                          const totals = calculateBillTotals(selectedTableForBill);

                          return (
                            <>
                              {/* Drawer Header */}
                              <View style={styles.drawerHeader}>
                                <View>
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                    <Text style={styles.drawerTableTitle}>{selectedTableForBill.tableNumber}</Text>
                                    <Text style={styles.drawerSectionText}>({selectedTableForBill.section})</Text>
                                  </View>
                                  <Text style={styles.drawerMetaSub}>
                                    {selectedTableForBill.guests} Guests • Dining for {selectedTableForBill.activeOrderTime}
                                  </Text>
                                </View>
                                <TouchableOpacity onPress={() => setSelectedTableForBill(null)} style={styles.closeBtn}>
                                  <Text style={styles.closeBtnText}>✕</Text>
                                </TouchableOpacity>
                              </View>

                              {/* Room Customer Mobile Info Card */}
                              {selectedTableForBill.type === 'ROOM' && !!selectedTableForBill.customerPhone && (
                                <View style={styles.drawerRoomCustomerCard}>
                                  <View style={styles.drawerRoomCustomerHeader}>
                                    <View style={styles.drawerRoomCustomerBadge}>
                                      <Text style={styles.drawerRoomCustomerBadgeText}>ROOM GUEST MOBILE</Text>
                                    </View>
                                    <Text style={styles.drawerRoomCustomerVerified}>✓ WhatsApp Verified</Text>
                                  </View>
                                  <View style={styles.drawerRoomCustomerBody}>
                                    <View style={{ flex: 1 }}>
                                      <Text style={styles.drawerRoomCustomerPhone}>
                                        {selectedTableForBill.customerPhone}
                                      </Text>
                                    </View>
                                    <TouchableOpacity
                                      style={styles.drawerRoomCallBtn}
                                      onPress={() => Linking.openURL(`tel:${selectedTableForBill.customerPhone}`)}
                                      activeOpacity={0.8}
                                    >
                                      <Text style={styles.drawerRoomCallBtnText}>📞 Call Guest</Text>
                                    </TouchableOpacity>
                                  </View>
                                </View>
                              )}

                              {/* Itemized Order List (grouped cleanly by KOT ticket) */}
                              <ScrollView style={styles.drawerScroll} showsVerticalScrollIndicator={false}>
                                {(() => {
                                  const orderGroups: Array<{
                                    orderId?: string;
                                    status: OrderItem['status'];
                                    rawStatus: string;
                                    placedAt?: string;
                                    items: OrderItem[];
                                  }> = [];
                                  const groupIndexByOrderId = new Map<string, number>();

                                  selectedTableForBill.orders.forEach((item) => {
                                    const key = item.orderId || `ungrouped-${item.status}`;
                                    const existingIdx = groupIndexByOrderId.get(key);
                                    if (existingIdx !== undefined) {
                                      orderGroups[existingIdx].items.push(item);
                                    } else {
                                      groupIndexByOrderId.set(key, orderGroups.length);
                                      orderGroups.push({
                                        orderId: item.orderId,
                                        status: item.status,
                                        rawStatus: String(item.orderStatus || item.status).toUpperCase(),
                                        placedAt: item.placedAt,
                                        items: [item],
                                      });
                                    }
                                  });

                                  return (
                                    <>
                                      <Text style={styles.drawerSectionHeading}>
                                        ITEMIZED ORDER BREAKDOWN ({selectedTableForBill.orders.length} ITEMS)
                                      </Text>

                                      {orderGroups.map((group, groupIdx) => {
                                        const isServed = group.status === 'SERVED';
                                        const isReady = group.status === 'READY';
                                        const canCancelBeforePrep =
                                          Boolean(group.orderId) &&
                                          (group.rawStatus === 'PLACED' || group.rawStatus === 'ACCEPTED');
                                        const orderNum = orderGroups.length - groupIdx;
                                        const timeLabel = group.placedAt
                                          ? new Date(group.placedAt).toLocaleTimeString([], {
                                              hour: '2-digit',
                                              minute: '2-digit',
                                            })
                                          : null;

                                        return (
                                          <View
                                            key={group.orderId || `group-${groupIdx}`}
                                            style={styles.drawerOrderGroupCard}
                                          >
                                            <View style={styles.drawerOrderGroupHeader}>
                                              <View style={{ flex: 1, marginRight: 8 }}>
                                                <Text style={styles.drawerOrderGroupTitle}>
                                                  {group.orderId ? `KOT #${orderNum}` : 'TABLE ITEMS'}
                                                  {timeLabel ? ` • ${timeLabel}` : ''}
                                                </Text>
                                                {selectedTableForBill.type === 'ROOM' && !!selectedTableForBill.customerPhone && (
                                                  <Text style={styles.drawerKotGuestPhone}>
                                                    Guest: {selectedTableForBill.customerPhone}
                                                  </Text>
                                                )}
                                              </View>
                                              <View
                                                style={[
                                                  styles.kotStatusTag,
                                                  isReady && styles.kotStatusReady,
                                                  isServed && styles.kotStatusServed,
                                                ]}
                                              >
                                                <Text style={styles.kotStatusTagText}>
                                                  {group.rawStatus === 'PREPARING'
                                                    ? 'COOKING'
                                                    : group.rawStatus}
                                                </Text>
                                              </View>
                                            </View>

                                            {group.items.map((o, itemIdx) => (
                                              <View
                                                key={o.id}
                                                style={[
                                                  styles.drawerItemRow,
                                                  itemIdx === group.items.length - 1 &&
                                                    (!group.orderId || isServed) && { borderBottomWidth: 0 },
                                                ]}
                                              >
                                                <View style={{ flex: 1 }}>
                                                  <Text style={styles.drawerItemName}>{o.name}</Text>
                                                  <Text style={styles.drawerItemSub}>
                                                    {o.qty} x ₹{o.price.toFixed(2)}
                                                    {o.notes ? ` • ${o.notes}` : ''}
                                                  </Text>
                                                </View>

                                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                                                  <Text style={styles.drawerItemTotal}>
                                                    ₹{(o.qty * o.price).toFixed(2)}
                                                  </Text>
                                                  <TouchableOpacity
                                                    style={styles.itemRemoveCloseBtn}
                                                    onPress={() => handleVoidItem(o.id, o.name)}
                                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                                    activeOpacity={0.7}
                                                    accessibilityLabel={`Remove ${o.name}`}
                                                  >
                                                    <Text style={styles.itemRemoveCloseIcon}>✕</Text>
                                                  </TouchableOpacity>
                                                </View>
                                              </View>
                                            ))}

                                            {group.orderId && !isServed && (
                                              <View style={styles.kotFooterActionsRow}>
                                                {canCancelBeforePrep && (
                                                  <TouchableOpacity
                                                    style={styles.kotCancelFooterBtn}
                                                    onPress={() =>
                                                      handleCancelOrder(
                                                        selectedTableForBill.id,
                                                        group.orderId!,
                                                        `KOT #${orderNum}`,
                                                      )
                                                    }
                                                    disabled={updatingOrderKey === group.orderId}
                                                    activeOpacity={0.75}
                                                  >
                                                    <Text style={styles.kotCancelFooterText}>
                                                      {updatingOrderKey === group.orderId
                                                        ? 'Updating...'
                                                        : 'Cancel Order'}
                                                    </Text>
                                                  </TouchableOpacity>
                                                )}
                                                <TouchableOpacity
                                                  style={[
                                                    styles.kotServeFooterBtn,
                                                    { flex: 1 },
                                                    isReady && styles.kotServeFooterBtnReady,
                                                  ]}
                                                  onPress={() =>
                                                    handleMarkOrderServed(
                                                      selectedTableForBill.id,
                                                      group.orderId!
                                                    )
                                                  }
                                                  disabled={updatingOrderKey === group.orderId}
                                                  activeOpacity={0.75}
                                                >
                                                  <Text
                                                    style={[
                                                      styles.kotServeFooterText,
                                                      isReady && styles.kotServeFooterTextReady,
                                                    ]}
                                                  >
                                                    {updatingOrderKey === group.orderId
                                                      ? 'Updating status...'
                                                      : 'Mark as Served'}
                                                  </Text>
                                                </TouchableOpacity>
                                              </View>
                                            )}
                                          </View>
                                        );
                                      })}
                                    </>
                                  );
                                })()}

                                {/* Quick Add Extra Items Button */}
                                <TouchableOpacity
                                  style={styles.addExtraItemsBtn}
                                  onPress={() => {
                                    const targetId = selectedTableForBill.id;
                                    setSelectedTableForBill(null);
                                    setPosTargetSpaceId(targetId);
                                    setPosBasket([]);
                                    setIsManualPosOpen(true);
                                  }}
                                >
                                  <Text style={styles.addExtraItemsText}>+ Add Extra Dish / Drinks</Text>
                                </TouchableOpacity>

                                {/* Discount Bar */}
                                <View style={styles.discountSection}>
                                  <Text style={styles.drawerSectionHeading}>DISCOUNT / PROMOTIONS</Text>
                                  <View style={{ flexDirection: 'row', gap: 8 }}>
                                    {[
                                      { label: '0%', rate: 0, reason: 'None' },
                                      { label: '5% Regular', rate: 5, reason: 'Loyalty 5%' },
                                      { label: '10% Happy Hour', rate: 10, reason: 'Happy Hour Promo' },
                                      { label: '15% VIP', rate: 15, reason: 'VIP Discount' },
                                    ].map((d) => (
                                      <TouchableOpacity
                                        key={d.label}
                                        style={[
                                          styles.discountChip,
                                          selectedTableForBill.discountPercent === d.rate && styles.discountChipActive,
                                        ]}
                                        onPress={() => handleApplyDiscount(d.rate, d.reason)}
                                      >
                                        <Text
                                          style={[
                                            styles.discountChipText,
                                            selectedTableForBill.discountPercent === d.rate && styles.discountChipTextActive,
                                          ]}
                                        >
                                          {d.label}
                                        </Text>
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                </View>

                                {/* Calculation Summary */}
                                <View style={styles.summaryBox}>
                                  <View style={styles.summaryRow}>
                                    <Text style={styles.summaryLabel}>Subtotal</Text>
                                    <Text style={styles.summaryVal}>₹{totals.subtotal.toFixed(2)}</Text>
                                  </View>
                                  {totals.discountAmt > 0 && (
                                    <View style={styles.summaryRow}>
                                      <Text style={[styles.summaryLabel, { color: '#059669' }]}>
                                        Discount ({selectedTableForBill.discountPercent}%)
                                      </Text>
                                      <Text style={[styles.summaryVal, { color: '#059669' }]}>-₹{totals.discountAmt.toFixed(2)}</Text>
                                    </View>
                                  )}
                                  <View style={styles.summaryRow}>
                                    <Text style={styles.summaryLabel}>CGST @ 2.5%</Text>
                                    <Text style={styles.summaryVal}>₹{totals.cgst.toFixed(2)}</Text>
                                  </View>
                                  <View style={styles.summaryRow}>
                                    <Text style={styles.summaryLabel}>SGST @ 2.5%</Text>
                                    <Text style={styles.summaryVal}>₹{totals.sgst.toFixed(2)}</Text>
                                  </View>
                                  {totals.roundOff !== 0 && (
                                    <View style={styles.summaryRow}>
                                      <Text style={styles.summaryLabel}>Round Off</Text>
                                      <Text style={styles.summaryVal}>
                                        {totals.roundOff > 0 ? `+₹${totals.roundOff.toFixed(2)}` : `-₹${Math.abs(totals.roundOff).toFixed(2)}`}
                                      </Text>
                                    </View>
                                  )}
                                  <View style={[styles.summaryRow, styles.summaryGrandTotalRow]}>
                                    <Text style={styles.grandTotalLabel}>TOTAL PAYABLE</Text>
                                    <Text style={styles.grandTotalValue}>₹{totals.grandTotal.toFixed(2)}</Text>
                                  </View>
                                </View>
                              </ScrollView>

                              {/* Drawer Footer Actions */}
                              <View style={styles.drawerFooterRow}>
                                <TouchableOpacity style={styles.settleBtn} onPress={handleOpenPayment}>
                                  <Text style={styles.settleBtnText}>SETTLE PAYMENT ₹{totals.grandTotal}</Text>
                                </TouchableOpacity>
                              </View>
                            </>
                          );
                        })()}
                      </View>
                    </View>
                  </Modal>

                  {/* ======================================================================== */}
                  {/* MODAL 3: MULTI-TENDER PAYMENT SETTLEMENT MODAL                           */}
                  {/* ======================================================================== */}
                  <Modal visible={isPaymentModalOpen} animationType="slide" transparent>
                    <View style={styles.drawerOverlay}>
                      <View style={styles.paymentContainer}>
                        {selectedTableForBill && (() => {
                          const totals = calculateBillTotals(selectedTableForBill);
                          const recCash = parseFloat(cashTendered) || 0;
                          const changeDue = Math.max(0, recCash - totals.grandTotal);

                          return (
                            <>
                              <View style={styles.drawerHeader}>
                                <View>
                                  <Text style={styles.drawerTableTitle}>Collect Payment</Text>
                                  <Text style={styles.drawerMetaSub}>{selectedTableForBill.tableNumber} • Grand Total: ₹{totals.grandTotal}</Text>
                                </View>
                                <TouchableOpacity onPress={() => setIsPaymentModalOpen(false)} style={styles.closeBtn}>
                                  <Text style={styles.closeBtnText}>✕</Text>
                                </TouchableOpacity>
                              </View>

                              {/* Payment Mode Selector Tabs */}
                              <View style={styles.paymentTabsRow}>
                                {[
                                  { key: 'CASH', label: '💵 Cash' },
                                  { key: 'UPI', label: '📱 UPI QR' },
                                  { key: 'CARD', label: '💳 Card' },
                                  { key: 'ROOM_FOLIO', label: '🏨 Room' },
                                  { key: 'SPLIT', label: '✂️ Split' },
                                ].map((tab) => (
                                  <TouchableOpacity
                                    key={tab.key}
                                    style={[styles.paymentTabBtn, paymentMode === tab.key && styles.paymentTabBtnActive]}
                                    onPress={() => setPaymentMode(tab.key as any)}
                                  >
                                    <Text style={[styles.paymentTabText, paymentMode === tab.key && styles.paymentTabTextActive]}>{tab.label}</Text>
                                  </TouchableOpacity>
                                ))}
                              </View>

                              <ScrollView style={{ padding: 16 }}>
                                {/* CASH MODE */}
                                {paymentMode === 'CASH' && (
                                  <View style={{ gap: 12 }}>
                                    <Text style={styles.tenderHeaderTitle}>CASH TENDERED & CHANGE CALCULATOR</Text>

                                    {/* Denomination Pills */}
                                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                                      {[totals.grandTotal, totals.grandTotal + 50, totals.grandTotal + 100, 500, 1000, 2000].map((d, i) => (
                                        <TouchableOpacity key={i} style={styles.denomChip} onPress={() => setCashTendered(d.toString())}>
                                          <Text style={styles.denomChipText}>₹{d}</Text>
                                        </TouchableOpacity>
                                      ))}
                                    </View>

                                    <View style={styles.tenderInputBox}>
                                      <Text style={styles.tenderInputLabel}>Cash Received from Diner (₹):</Text>
                                      <TextInput
                                        style={styles.tenderInput}
                                        keyboardType="numeric"
                                        value={cashTendered}
                                        onChangeText={setCashTendered}
                                      />
                                    </View>

                                    {/* Live Change Due Display */}
                                    <View style={[styles.changeBox, recCash < totals.grandTotal && styles.changeBoxShort]}>
                                      <Text style={styles.changeLabel}>
                                        {recCash >= totals.grandTotal ? 'RETURN CHANGE TO GUEST' : 'SHORT AMOUNT'}
                                      </Text>
                                      <Text style={[styles.changeAmount, recCash < totals.grandTotal && styles.changeAmountShort]}>
                                        ₹{Math.abs(changeDue).toFixed(2)}
                                      </Text>
                                    </View>
                                  </View>
                                )}

                                {/* DYNAMIC UPI QR MODE */}
                                {paymentMode === 'UPI' && (
                                  <View style={{ alignItems: 'center', paddingVertical: 10, gap: 12 }}>
                                    <Text style={styles.tenderHeaderTitle}>SCAN DYNAMIC UPI QR CODE</Text>
                                    {/* High-Contrast QR Code Visual Representation */}
                                    <View style={styles.qrCodeBox}>
                                      <View style={styles.qrInnerPattern}>
                                        <Text style={styles.qrCodeEmoji}>📱</Text>
                                        <Text style={styles.qrAmountText}>₹{totals.grandTotal}</Text>
                                      </View>
                                    </View>
                                    <Text style={styles.vpaText}>UPI VPA: wharf.pos@icici</Text>
                                    <Text style={styles.upiHintText}>Diner can scan using GPay, PhonePe, Paytm, or BHIM.</Text>
                                  </View>
                                )}

                                {/* CARD TERMINAL MODE */}
                                {paymentMode === 'CARD' && (
                                  <View style={{ gap: 12 }}>
                                    <Text style={styles.tenderHeaderTitle}>CARD / POS TERMINAL REFERENCE</Text>
                                    <View style={styles.tenderInputBox}>
                                      <Text style={styles.tenderInputLabel}>Swipe on EDC Machine and enter approval code:</Text>
                                      <TextInput
                                        style={styles.tenderInput}
                                        placeholder="Approval Code / RRN (e.g. 849201)"
                                        placeholderTextColor="#9CA3AF"
                                        value={cardApprovalCode}
                                        onChangeText={setCardApprovalCode}
                                      />
                                    </View>
                                    <Text style={styles.metricSub}>Approval code ensures settlement balances with card batch reports.</Text>
                                  </View>
                                )}

                                {/* HOTEL ROOM CHARGE MODE */}
                                {paymentMode === 'ROOM_FOLIO' && (
                                  <View style={{ gap: 12 }}>
                                    <Text style={styles.tenderHeaderTitle}>TRANSFER TO HOTEL ROOM FOLIO</Text>
                                    <View style={styles.roomFolioCard}>
                                      <Text style={styles.roomFolioTitle}>Destination: {selectedTableForBill.tableNumber}</Text>
                                      <Text style={styles.roomFolioSub}>Guest Name: Verified Registered In-house Guest</Text>
                                      <Text style={styles.roomFolioAmount}>Amount to Charge: ₹{totals.grandTotal}</Text>
                                    </View>
                                    <Text style={styles.metricSub}>Transfers charge to front-desk folio for settlement at checkout.</Text>
                                  </View>
                                )}

                                {/* SPLIT BILL MODE */}
                                {paymentMode === 'SPLIT' && (
                                  <View style={{ gap: 12 }}>
                                    <Text style={styles.tenderHeaderTitle}>EQUAL BILL SPLIT CALCULATOR</Text>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                                      <Text style={styles.splitGuestsLabel}>Number of Guests:</Text>
                                      {[2, 3, 4, 5].map((num) => (
                                        <TouchableOpacity
                                          key={num}
                                          style={[styles.denomChip, splitGuestsCount === num && styles.denomChipActive]}
                                          onPress={() => setSplitGuestsCount(num)}
                                        >
                                          <Text style={[styles.denomChipText, splitGuestsCount === num && styles.denomChipTextActive]}>
                                            {num} Pax
                                          </Text>
                                        </TouchableOpacity>
                                      ))}
                                    </View>

                                    <View style={styles.changeBox}>
                                      <Text style={styles.changeLabel}>EACH GUEST PAYS EXACTLY</Text>
                                      <Text style={styles.changeAmount}>₹{(totals.grandTotal / splitGuestsCount).toFixed(2)}</Text>
                                    </View>
                                  </View>
                                )}
                              </ScrollView>

                              {/* Settlement Execution Button */}
                              <View style={styles.paymentFooter}>
                                <TouchableOpacity style={styles.finalSettleBtn} onPress={handleFinalSettlement} activeOpacity={0.8}>
                                  <Text style={styles.finalSettleBtnText}>CONFIRM SETTLEMENT & PRINT RECEIPT</Text>
                                </TouchableOpacity>
                              </View>
                            </>
                          );
                        })()}
                      </View>
                    </View>
                  </Modal>

                  {/* ======================================================================== */}
                  {/* MODAL 4: THERMAL RECEIPT PREVIEW (58mm / 80mm ESC/POS Layout)            */}
                  {/* ======================================================================== */}
                  <Modal visible={isReceiptModalOpen} animationType="fade" transparent>
                    <View style={styles.receiptOverlay}>
                      <View style={styles.receiptContainer}>
                        {lastSettledBill && (
                          <>
                            <View style={styles.receiptHeader}>
                              <Text style={styles.receiptBrand}>{user.restaurantName.toUpperCase()}</Text>
                              <Text style={styles.receiptSub}>{user.outletLocation || 'POS Terminal'}</Text>
                              <Text style={styles.receiptLic}>TAX INVOICE • POS SETTLEMENT</Text>
                              <Text style={styles.receiptDashed}>--------------------------------</Text>
                            </View>

                            <View style={styles.receiptMetaRow}>
                              <Text style={styles.receiptMetaText}>Bill: {lastSettledBill.billNumber}</Text>
                              <Text style={styles.receiptMetaText}>{lastSettledBill.settledAt}</Text>
                            </View>
                            <View style={styles.receiptMetaRow}>
                              <Text style={styles.receiptMetaText}>Space: {lastSettledBill.tableNumber}</Text>
                              <Text style={styles.receiptMetaText}>Cashier: {user.name}</Text>
                            </View>
                            <Text style={styles.receiptDashed}>--------------------------------</Text>

                            <View style={styles.receiptSummary}>
                              <View style={styles.receiptRow}>
                                <Text style={styles.receiptLabel}>Items Subtotal ({lastSettledBill.itemsCount}):</Text>
                                <Text style={styles.receiptVal}>₹{lastSettledBill.subtotal.toFixed(2)}</Text>
                              </View>
                              {lastSettledBill.discount > 0 && (
                                <View style={styles.receiptRow}>
                                  <Text style={styles.receiptLabel}>Discount Applied:</Text>
                                  <Text style={styles.receiptVal}>-₹{lastSettledBill.discount.toFixed(2)}</Text>
                                </View>
                              )}
                              <View style={styles.receiptRow}>
                                <Text style={styles.receiptLabel}>GST (CGST + SGST 5%):</Text>
                                <Text style={styles.receiptVal}>₹{lastSettledBill.tax.toFixed(2)}</Text>
                              </View>
                              <Text style={styles.receiptDashed}>--------------------------------</Text>
                              <View style={styles.receiptRow}>
                                <Text style={styles.receiptGrandLabel}>GRAND TOTAL:</Text>
                                <Text style={styles.receiptGrandVal}>₹{lastSettledBill.grandTotal.toFixed(2)}</Text>
                              </View>
                              <View style={styles.receiptRow}>
                                <Text style={styles.receiptLabel}>Payment Method:</Text>
                                <Text style={styles.receiptVal}>{lastSettledBill.paymentMode}</Text>
                              </View>
                              {lastSettledBill.paymentRef && (
                                <View style={styles.receiptRow}>
                                  <Text style={styles.receiptLabel}>Ref / Approval:</Text>
                                  <Text style={styles.receiptVal}>{lastSettledBill.paymentRef}</Text>
                                </View>
                              )}
                            </View>

                            <Text style={styles.receiptDashed}>--------------------------------</Text>
                            <Text style={styles.receiptFooterText}>Thank you for dining with us! Visit again.</Text>

                            {/* Actions */}
                            <View style={styles.receiptActionsRow}>
                              <TouchableOpacity
                                style={styles.printBtn}
                                onPress={() => {
                                  showAlert('Thermal Print', 'Receipt sent to counter 80mm thermal printer.');
                                }}
                              >
                                <Text style={styles.printBtnText}>🖨️ PRINT</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={styles.waBtn}
                                onPress={() => {
                                  showAlert('WhatsApp Sent', 'Invoice sent to guest WhatsApp.');
                                }}
                              >
                                <Text style={styles.waBtnText}>💬 WHATSAPP</Text>
                              </TouchableOpacity>

                              <TouchableOpacity style={styles.doneBtn} onPress={() => setIsReceiptModalOpen(false)}>
                                <Text style={styles.doneBtnText}>DONE</Text>
                              </TouchableOpacity>
                            </View>
                          </>
                        )}
                      </View>
                    </View>
                  </Modal>

                  {/* ======================================================================== */}
                  {/* MODAL 5: TABLE / ROOM TRANSFER MODAL                                     */}
                  {/* ======================================================================== */}
                  <Modal visible={isTransferModalOpen} animationType="fade" transparent>
                    <View style={styles.drawerOverlay}>
                      <View style={styles.transferContainer}>
                        <Text style={styles.modalTopHeaderTitle}>Transfer Dining Session</Text>
                        <Text style={styles.modalTopHeaderSub}>Move active orders from {selectedTableForBill?.tableNumber} to another space:</Text>

                        <View style={{ marginVertical: 12 }}>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
                            {tables
                              .filter((t) => t.status === 'VACANT')
                              .map((t) => (
                                <TouchableOpacity
                                  key={t.id}
                                  style={[styles.destChip, transferTargetId === t.id && styles.destChipActive]}
                                  onPress={() => setTransferTargetId(t.id)}
                                >
                                  <Text style={[styles.destChipText, transferTargetId === t.id && styles.destChipTextActive]}>
                                    {t.tableNumber} ({t.section})
                                  </Text>
                                </TouchableOpacity>
                              ))}
                          </ScrollView>
                        </View>

                        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 10 }}>
                          <TouchableOpacity style={styles.transferCancelBtn} onPress={() => setIsTransferModalOpen(false)}>
                            <Text style={styles.transferCancelBtnText}>CANCEL</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.transferConfirmBtn} onPress={handleExecuteTransfer}>
                            <Text style={styles.transferConfirmBtnText}>CONFIRM TRANSFER</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </Modal>

                  {/* ======================================================================== */}
                  {/* MODAL 6: PETTY CASH LOG PAYOUT MODAL                                     */}
                  {/* ======================================================================== */}
                  <Modal visible={isCashDropModalOpen} animationType="fade" transparent>
                    <View style={styles.drawerOverlay}>
                      <View style={styles.transferContainer}>
                        <Text style={styles.modalTopHeaderTitle}>Log Petty Cash Payout</Text>
                        <Text style={styles.modalTopHeaderSub}>Record emergency cash drawer expense:</Text>

                        <TextInput
                          style={[styles.tenderInput, { marginVertical: 8 }]}
                          placeholder="Reason (e.g. Extra lemons, ice bag purchase)"
                          placeholderTextColor="#9CA3AF"
                          value={payoutReason}
                          onChangeText={setPayoutReason}
                        />

                        <TextInput
                          style={[styles.tenderInput, { marginBottom: 12 }]}
                          placeholder="Amount (₹)"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={payoutAmount}
                          onChangeText={setPayoutAmount}
                        />

                        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
                          <TouchableOpacity style={styles.transferCancelBtn} onPress={() => setIsCashDropModalOpen(false)}>
                            <Text style={styles.transferCancelBtnText}>CANCEL</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={styles.transferConfirmBtn} onPress={handleAddPettyCash}>
                            <Text style={styles.transferConfirmBtnText}>SAVE PAYOUT</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </Modal>

                  {/* ======================================================================== */}
                  {/* MODAL 7: SHIFT CLOSE Z-REPORT MODAL                                      */}
                  {/* ======================================================================== */}
                  <Modal visible={isShiftCloseModalOpen} animationType="fade" transparent>
                    <View style={styles.drawerOverlay}>
                      <View style={styles.transferContainer}>
                        <Text style={styles.modalTopHeaderTitle}>Close Shift & Cash Reconciliation</Text>
                        <Text style={styles.modalTopHeaderSub}>Verify physical drawer cash before shift sign-off:</Text>

                        <View style={styles.reconRow}>
                          <Text style={styles.reconLabel}>Opening Cash Float:</Text>
                          <Text style={styles.reconVal}>₹{openingFloat.toFixed(2)}</Text>
                        </View>
                        <View style={styles.reconRow}>
                          <Text style={styles.reconLabel}>Cash Sales Added:</Text>
                          <Text style={styles.reconVal}>+₹{shiftSummary.cashSales.toFixed(2)}</Text>
                        </View>
                        <View style={styles.reconRow}>
                          <Text style={styles.reconLabel}>Petty Cash Deductions:</Text>
                          <Text style={styles.reconVal}>-₹{shiftSummary.totalPayouts.toFixed(2)}</Text>
                        </View>
                        <View style={[styles.reconRow, { borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 6 }]}>
                          <Text style={[styles.reconLabel, { fontWeight: '700' }]}>Expected Drawer Cash:</Text>
                          <Text style={[styles.reconVal, { fontWeight: '700', color: '#059669' }]}>
                            ₹{shiftSummary.expectedCashInDrawer.toFixed(2)}
                          </Text>
                        </View>

                        <TextInput
                          style={[styles.tenderInput, { marginVertical: 12 }]}
                          placeholder="Enter Actual Counted Physical Cash (₹)"
                          placeholderTextColor="#9CA3AF"
                          keyboardType="numeric"
                          value={actualCashCounted}
                          onChangeText={setActualCashCounted}
                        />

                        <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
                          <TouchableOpacity style={styles.transferCancelBtn} onPress={() => setIsShiftCloseModalOpen(false)}>
                            <Text style={styles.transferCancelBtnText}>CANCEL</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.transferConfirmBtn}
                            onPress={() => {
                              setIsShiftCloseModalOpen(false);
                              showAlert(
                                'Shift Closed! 📜',
                                'Shift successfully reconciled and Z-Report generated.'
                              );
                            }}
                          >
                            <Text style={styles.transferConfirmBtnText}>CLOSE & PRINT Z-REPORT</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  </Modal>

                  {/* Add / Edit Item Modal for Menu Section */}
                  <AddItemModal
                    visible={isAddItemOpen}
                    initialData={editingItem}
                    onClose={() => {
                      setIsAddItemOpen(false);
                      setEditingItem(null);
                    }}
                    onAddItem={handleAddNewMenuItem}
                    onUpdateItem={handleUpdateMenuItem}
                    onDeleteItem={handleDeleteMenuItem}
                  />

                  {/* Add Table / Room Modal for Biller Home Page */}
                  <AddTableModal
                    visible={isAddTableOpen}
                    onClose={() => setIsAddTableOpen(false)}
                    onAdd={handleCreateTable}
                  />

                  {/* Curved Bottom Navigation with Elevated Center "+" Button for Manual POS */}
                  <CurvedBottomNav
                    tabs={navTabs}
                    activeKey={activeNavTab}
                    onTabPress={(key) => {
                      if (key === 'MANUAL_POS') {
                        // Trigger Manual POS directly
                        setPosBasket([]);
                        setIsManualPosOpen(true);
                      } else {
                        setActiveNavTab(key as any);
                      }
                    }}
                  />
                </SafeAreaView>
              );
            }

            const WEB_INPUT_NO_OUTLINE =
  Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {};

const styles = StyleSheet.create({
              safeArea: {
                flex: 1,
                backgroundColor: '#F9FAFB',
              },
              content: {
                flex: 1,
              },
              scrollContainer: {
                padding: 16,
                paddingBottom: 95,
                maxWidth: 720,
                width: '100%',
                alignSelf: 'center',
              },

              /* Floor Header */
              floorHeader: {
                marginBottom: 16,
                paddingBottom: 10,
                borderBottomWidth: 1,
                borderBottomColor: '#E5E7EB',
              },
              floorHeaderTitleRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              floorTitle: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '700',
                color: '#111827',
                letterSpacing: 0.6,
              },
              floorSubtitle: {
                fontFamily: FONTS.regular,
                fontSize: 12,
                color: '#6B7280',
                marginTop: 2,
              },
              quickPunchBtn: {
                backgroundColor: ACTIVE_BLUE,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 6,
              },
              quickPunchBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 10,
                fontWeight: '700',
                color: '#FFFFFF',
                letterSpacing: 0.5,
              },
              floorSearchBox: {
                flexDirection: 'row',
                alignItems: 'center',
                height: 40,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 12,
                marginTop: 10,
                gap: 8,
              },
              floorSearchInput: {
                flex: 1,
                height: '100%',
                fontFamily: FONTS.regular,
                fontSize: 13.5,
                color: '#111827',
                ...WEB_INPUT_NO_OUTLINE,
              },
              floorSearchClearBtn: {
                paddingHorizontal: 4,
                paddingVertical: 2,
              },
              floorSearchClearText: {
                fontSize: 13,
                fontWeight: '700',
                color: '#9CA3AF',
              },
              floorEmptySearchCard: {
                width: '100%',
                backgroundColor: '#FFFFFF',
                padding: 24,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                alignItems: 'center',
              },
              floorEmptyResetBtn: {
                marginTop: 10,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 6,
                backgroundColor: '#F3F4F6',
              },
              floorEmptyResetText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#111827',
              },
              filterScroll: {
                flexDirection: 'row',
                gap: 8,
                marginTop: 10,
              },
              filterChip: {
                paddingHorizontal: 16,
                paddingVertical: 7,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              },
              filterChipActive: {
                borderColor: '#111827',
                borderWidth: 1.5,
                backgroundColor: '#FFFFFF',
              },
              filterChipText: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '600',
                color: '#6B7280',
                letterSpacing: 0.3,
              },
              filterChipTextActive: {
                color: '#111827',
                fontWeight: '700',
              },

              /* Table Grid */
              tableGrid: {
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
              },
              tableCard: {
                backgroundColor: '#FFFFFF',
                borderWidth: 1.5,
                borderColor: '#E5E7EB',
                borderRadius: 10,
                padding: 12,
                flexBasis: '48%',
                flexGrow: 1,
                minHeight: 125,
                justifyContent: 'space-between',
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 2,
                elevation: 2,
              },
              tableCardVacant: {
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                borderStyle: 'dashed',
              },
              tableCardDining: {
                borderColor: '#334155',
              },
              tableCardCalling: {
                borderColor: '#D97706',
                backgroundColor: '#FFFBEB',
              },
              tableCardHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
              },
              tableNumberText: {
                fontFamily: FONTS.bold,
                fontSize: 16,
                fontWeight: '800',
                color: '#111827',
              },
              tableSectionText: {
                fontFamily: FONTS.regular,
                fontSize: 10,
                color: '#9CA3AF',
              },
              textMuted: {
                color: '#9CA3AF',
              },
              statusPill: {
                paddingHorizontal: 6,
                paddingVertical: 2.5,
                borderRadius: 4,
              },
              statusPillVacant: {
                backgroundColor: '#F3F4F6',
              },
              statusPillDining: {
                backgroundColor: '#EEF2FF',
              },
              statusPillCalling: {
                backgroundColor: '#FEF3C7',
              },
              statusPillText: {
                fontFamily: FONTS.bold,
                fontSize: 9,
                fontWeight: '700',
                color: '#4B5563',
                letterSpacing: 0.4,
              },
              statusPillTextVacant: {
                color: '#6B7280',
              },
              tableCardBody: {
                marginTop: 8,
              },
              tableCardBodyEmpty: {
                alignItems: 'center',
                justifyContent: 'center',
                flex: 1,
                paddingVertical: 8,
              },
              vacantLabel: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '700',
                color: '#9CA3AF',
                letterSpacing: 0.8,
              },
              punchHintText: {
                fontFamily: FONTS.regular,
                fontSize: 9,
                color: ACTIVE_BLUE,
                marginTop: 2,
              },
              tableAmount: {
                fontFamily: FONTS.bold,
                fontSize: 17,
                fontWeight: '800',
                color: '#111827',
              },
              tableGuests: {
                fontFamily: FONTS.regular,
                fontSize: 11,
                color: '#6B7280',
                marginTop: 1,
              },
              cardRoomGuestBox: {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: '#EFF6FF',
                borderWidth: 1,
                borderColor: '#BFDBFE',
                borderRadius: 6,
                paddingHorizontal: 6,
                paddingVertical: 3,
                marginTop: 5,
              },
              cardRoomGuestIcon: {
                fontSize: 10,
              },
              cardRoomGuestText: {
                fontFamily: FONTS.bold,
                fontSize: 10,
                fontWeight: '700',
                color: '#1D4ED8',
                letterSpacing: 0.2,
              },
              cardKitchenBox: {
                marginTop: 8,
                backgroundColor: '#F9FAFB',
                borderRadius: 6,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                padding: 7,
              },
              cardKitchenHeader: {
                marginBottom: 4,
              },
              cardKitchenTitle: {
                fontFamily: FONTS.bold,
                fontSize: 9.5,
                fontWeight: '700',
                color: '#4B5563',
                letterSpacing: 0.4,
              },
              cardKitchenList: {
                gap: 4,
              },
              cardKitchenItemRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              cardKitchenItemName: {
                fontFamily: FONTS.medium,
                fontSize: 11,
                color: '#1F2937',
                flex: 1,
                marginRight: 6,
              },
              cardKitchenStatusBadge: {
                paddingHorizontal: 5,
                paddingVertical: 1.5,
                borderRadius: 4,
              },
              cardKitchenStatusText: {
                fontFamily: FONTS.bold,
                fontSize: 8.5,
                fontWeight: '700',
                letterSpacing: 0.3,
              },
              badgePreparing: {
                backgroundColor: '#FEF3C7',
              },
              badgePreparingText: {
                color: '#B45309',
              },
              badgeReady: {
                backgroundColor: '#D1FAE5',
              },
              badgeReadyText: {
                color: '#065F46',
              },
              badgeServed: {
                backgroundColor: '#F3F4F6',
              },
              badgeServedText: {
                color: '#4B5563',
              },
              cardKitchenMoreText: {
                fontFamily: FONTS.regular,
                fontSize: 9.5,
                fontStyle: 'italic',
                color: '#6B7280',
                marginTop: 2,
              },
              settleActionBtn: {
                marginTop: 8,
                borderWidth: 1,
                borderColor: '#D1D5DB',
                borderRadius: 6,
                paddingVertical: 5,
                alignItems: 'center',
                backgroundColor: '#FFFFFF',
              },
              settleActionText: {
                fontFamily: FONTS.bold,
                fontSize: 10,
                fontWeight: '700',
                color: '#111827',
                letterSpacing: 0.5,
              },

              /* Alerts */
              alertsContainer: {
                marginBottom: 16,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E5E7EB',
                borderRadius: 10,
                padding: 14,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.04,
                shadowRadius: 2,
                elevation: 2,
              },
              alertHeaderRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 8,
              },
              viewMoreHeaderBtn: {
                paddingVertical: 2,
                paddingHorizontal: 6,
              },
              viewMoreHeaderBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#2563EB',
              },
              viewMoreFooterBtn: {
                marginTop: 8,
                paddingTop: 8,
                borderTopWidth: 1,
                borderTopColor: '#F3F4F6',
                alignItems: 'center',
              },
              viewMoreFooterBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 11.5,
                fontWeight: '700',
                color: '#2563EB',
              },
              alertSectionTitle: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '700',
                color: '#111827',
                letterSpacing: 0.6,
              },
              alertCard: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 10,
                borderTopWidth: 1,
                borderTopColor: '#F3F4F6',
              },
              alertLeft: {
                flex: 1,
                marginRight: 10,
              },
              alertBadge: {
                backgroundColor: '#EFF6FF',
                alignSelf: 'flex-start',
                paddingHorizontal: 7,
                paddingVertical: 2,
                borderRadius: 4,
                marginBottom: 3,
                borderWidth: 1,
                borderColor: '#BFDBFE',
              },
              alertBadgeText: {
                fontFamily: FONTS.bold,
                fontSize: 9.5,
                fontWeight: '700',
                color: ACTIVE_BLUE,
                letterSpacing: 0.5,
              },
              alertTable: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                fontWeight: '700',
                color: '#111827',
              },
              alertDetail: {
                fontFamily: FONTS.regular,
                fontSize: 11.5,
                color: '#4B5563',
                marginTop: 1,
              },
              attendBtn: {
                backgroundColor: '#10B981',
                paddingHorizontal: 14,
                paddingVertical: 7,
                borderRadius: 8,
                shadowColor: '#10B981',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.2,
                shadowRadius: 2,
                elevation: 2,
              },
              attendBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#FFFFFF',
                letterSpacing: 0.5,
              },
              emptyCard: {
                backgroundColor: '#FFFFFF',
                padding: 30,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                alignItems: 'center',
              },
              emptyTitle: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                color: '#111827',
              },
              emptySubtitle: {
                fontFamily: FONTS.regular,
                fontSize: 12,
                color: '#6B7280',
                marginTop: 2,
              },
              alertCardFull: {
                backgroundColor: '#FFFFFF',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                padding: 14,
                gap: 4,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.04,
                shadowRadius: 2,
                elevation: 2,
              },
              alertCardFullHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              alertTimeText: {
                fontSize: 10,
                color: '#9CA3AF',
              },
              alertCardFullTable: {
                fontFamily: FONTS.bold,
                fontSize: 15,
                color: '#111827',
              },
              alertCardFullDetail: {
                fontSize: 12,
                color: '#4B5563',
              },
              attendBtnFull: {
                backgroundColor: '#10B981',
                paddingVertical: 9,
                alignItems: 'center',
                borderRadius: 8,
                marginTop: 6,
                shadowColor: '#10B981',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.2,
                shadowRadius: 2,
                elevation: 2,
              },

              /* Live KOT */
              kotCard: {
                backgroundColor: '#FFFFFF',
                padding: 12,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                gap: 4,
              },
              kotTableText: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                color: '#111827',
              },
              kotItemsText: {
                fontSize: 13,
                color: '#374151',
              },
              kotMetaText: {
                fontSize: 11,
                color: '#9CA3AF',
              },

              /* Shift Register */
              zReportBtn: {
                backgroundColor: '#DC2626',
                paddingHorizontal: 8,
                paddingVertical: 4.5,
                borderRadius: 6,
              },
              zReportBtnText: {
                color: '#FFFFFF',
                fontSize: 9.5,
                fontFamily: FONTS.bold,
                fontWeight: '700',
              },
              shiftCardGrid: {
                flexDirection: 'row',
                gap: 10,
              },
              shiftMetricCard: {
                flex: 1,
                backgroundColor: '#FFFFFF',
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                padding: 12,
              },
              metricLabel: {
                fontSize: 9.5,
                fontFamily: FONTS.bold,
                color: '#6B7280',
                letterSpacing: 0.5,
              },
              metricValue: {
                fontSize: 18,
                fontFamily: FONTS.bold,
                fontWeight: '800',
                color: '#111827',
                marginTop: 4,
              },
              metricSub: {
                fontSize: 10.5,
                color: '#9CA3AF',
                marginTop: 2,
              },
              tenderBreakdownCard: {
                backgroundColor: '#FFFFFF',
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                padding: 14,
                gap: 10,
              },
              tenderHeaderTitle: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#4B5563',
                letterSpacing: 0.6,
              },
              tenderRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 6,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              tenderLabel: {
                fontSize: 12,
                color: '#374151',
                fontWeight: '500',
              },
              tenderValue: {
                fontSize: 13,
                fontFamily: FONTS.bold,
                fontWeight: '700',
                color: '#111827',
              },
              addPayoutBtn: {
                paddingHorizontal: 8,
                paddingVertical: 3,
                backgroundColor: '#F3F4F6',
                borderRadius: 4,
              },
              addPayoutBtnText: {
                fontSize: 9,
                fontFamily: FONTS.bold,
                color: '#111827',
              },
              journalRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              journalBillNo: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                color: '#111827',
              },
              journalAmount: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                color: '#111827',
              },
              receiptPill: {
                fontSize: 9,
                color: ACTIVE_BLUE,
                fontWeight: '700',
                marginTop: 2,
              },

              /* Modals Fullscreen & Drawer */
              modalFullScreen: {
                flex: 1,
                backgroundColor: '#FFFFFF',
              },
              modalTopHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              modalTopHeaderTitle: {
                fontFamily: FONTS.bold,
                fontSize: 16,
                fontWeight: '700',
                color: '#111827',
              },
              modalTopHeaderSub: {
                fontSize: 11,
                color: '#6B7280',
              },
              closeBtn: {
                padding: 6,
              },
              closeBtnText: {
                fontSize: 18,
                color: '#9CA3AF',
                fontWeight: '700',
              },
              /* Add Order Screen Styles (Matches Reference UI) */
              addOrderFullScreen: {
                flex: 1,
                backgroundColor: '#FFFFFF',
              },
              addOrderHeader: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
                backgroundColor: '#FFFFFF',
              },
              addOrderBackBtn: {
                width: 32,
                height: 32,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 10,
              },
              addOrderBackChevronBox: {
                width: 24,
                height: 24,
                alignItems: 'center',
                justifyContent: 'center',
              },
              addOrderBackChevron: {
                width: 10,
                height: 10,
                borderLeftWidth: 2.2,
                borderBottomWidth: 2.2,
                borderColor: '#111827',
                transform: [{ rotate: '45deg' }],
                marginLeft: 3,
              },
              addOrderTitleContainer: {
                flex: 1,
                justifyContent: 'center',
              },
              addOrderTitleText: {
                fontFamily: FONTS.bold,
                fontSize: 18,
                fontWeight: '700',
                color: '#111827',
                lineHeight: 22,
              },
              addOrderTargetDropdown: {
                flexDirection: 'row',
                alignItems: 'center',
                alignSelf: 'flex-start',
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E5E7EB',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 5,
                marginTop: 5,
                gap: 6,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.04,
                shadowRadius: 2,
                elevation: 1,
              },
              dropdownStatusDot: {
                width: 6,
                height: 6,
                borderRadius: 3,
              },
              statusDotVacant: {
                backgroundColor: '#10B981',
              },
              statusDotDining: {
                backgroundColor: '#F59E0B',
              },
              statusDotCalling: {
                backgroundColor: '#DC2626',
              },
              addOrderTargetDropdownMain: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '700',
                color: '#111827',
              },
              addOrderTargetDropdownDivider: {
                fontSize: 11,
                color: '#D1D5DB',
              },
              addOrderTargetDropdownSub: {
                fontSize: 12,
                color: '#6B7280',
                fontWeight: '500',
              },
              dropdownChevronBox: {
                width: 12,
                height: 12,
                alignItems: 'center',
                justifyContent: 'center',
                marginLeft: 2,
              },
              dropdownChevron: {
                width: 5,
                height: 5,
                borderLeftWidth: 1.5,
                borderBottomWidth: 1.5,
                borderColor: '#6B7280',
                transform: [{ rotate: '-45deg' }],
                marginTop: -2,
              },
              addOrderSearchRow: {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 16,
                paddingTop: 12,
                paddingBottom: 6,
              },
              addOrderSearchBox: {
                flex: 1,
                height: 48,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 14,
                gap: 10,
              },
              addOrderSearchIcon: {
                fontSize: 15,
                color: '#9CA3AF',
              },
              addOrderSearchInput: {
                flex: 1,
                height: '100%',
                fontSize: 15,
                color: '#111827',
                fontFamily: FONTS.regular,
                ...WEB_INPUT_NO_OUTLINE,
              },
              addOrderMicBtn: {
                width: 48,
                height: 48,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              },
              addOrderMicIcon: {
                fontSize: 20,
                color: '#4F46E5',
              },
              addOrderCategoryWrapper: {
                paddingBottom: 6,
              },
              addOrderCategoryScroll: {
                flexDirection: 'row',
                gap: 8,
                paddingHorizontal: 16,
                paddingVertical: 6,
              },
              addOrderCategoryChip: {
                paddingHorizontal: 18,
                paddingVertical: 7,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              },
              addOrderCategoryChipActive: {
                borderColor: '#111827',
                borderWidth: 1.5,
                backgroundColor: '#FFFFFF',
              },
              addOrderCategoryChipText: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '600',
                color: '#6B7280',
              },
              addOrderCategoryChipTextActive: {
                color: '#111827',
                fontWeight: '700',
              },
              addOrderGridScroll: {
                flex: 1,
              },
              addOrderGridContainer: {
                paddingHorizontal: 16,
                paddingTop: 6,
                paddingBottom: 130,
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'flex-start',
                gap: 12,
              },
              addOrderCard: {
                width: '30.5%',
                marginBottom: 8,
              },
              addOrderImageWrapper: {
                width: '100%',
                aspectRatio: 1,
                borderRadius: 14,
                overflow: 'hidden',
                backgroundColor: '#F3F4F6',
                position: 'relative',
              },
              addOrderImage: {
                width: '100%',
                height: '100%',
              },
              addOrderPriceBadge: {
                position: 'absolute',
                top: 6,
                right: 6,
                backgroundColor: 'rgba(55, 65, 81, 0.65)',
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 6,
              },
              addOrderPriceText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#FFFFFF',
              },
              addOrderPlusBtn: {
                position: 'absolute',
                bottom: 6,
                right: 6,
                width: 28,
                height: 28,
                borderRadius: 8,
                backgroundColor: '#FFFFFF',
                borderWidth: 1.5,
                borderColor: '#2563EB',
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.15,
                shadowRadius: 2,
                elevation: 2,
              },
              addOrderPlusBtnActive: {
                backgroundColor: '#2563EB',
                borderColor: '#2563EB',
              },
              addOrderPlusBtnDisabled: {
                borderColor: '#D1D5DB',
                backgroundColor: '#F3F4F6',
              },
              addOrderPlusText: {
                fontFamily: FONTS.bold,
                fontSize: 18,
                lineHeight: 20,
                fontWeight: '700',
                color: '#2563EB',
              },
              addOrderPlusTextActive: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '800',
                color: '#FFFFFF',
              },
              addOrderDishName: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '600',
                color: '#111827',
                marginTop: 6,
                lineHeight: 16,
              },
              addOrderOutOfStockText: {
                fontFamily: FONTS.regular,
                fontSize: 11,
                fontStyle: 'italic',
                color: '#C25E3E',
                marginTop: 2,
              },
              addOrderFloatingSummary: {
                position: 'absolute',
                bottom: 74,
                left: 16,
                right: 16,
                backgroundColor: '#111827',
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 9,
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.25,
                shadowRadius: 4,
                elevation: 5,
              },
              addOrderSummaryCount: {
                fontSize: 12,
                fontWeight: '700',
                color: '#FFFFFF',
              },
              addOrderSummaryTotal: {
                fontSize: 12,
                fontWeight: '700',
                color: '#93C5FD',
              },
              addOrderClearBtnText: {
                fontSize: 11,
                fontWeight: '700',
                color: '#F87171',
                textTransform: 'uppercase',
              },
              addOrderBottomBar: {
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: '#FFFFFF',
                borderTopWidth: 1,
                borderTopColor: '#F3F4F6',
                paddingHorizontal: 16,
                paddingVertical: 12,
                flexDirection: 'row',
                gap: 12,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: -2 },
                shadowOpacity: 0.05,
                shadowRadius: 3,
                elevation: 4,
              },
              addOrderTableSelectBtn: {
                flex: 1,
                height: 48,
                borderRadius: 12,
                backgroundColor: '#FFFFFF',
                borderWidth: 1.5,
                borderColor: '#D1D5DB',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 10,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.04,
                shadowRadius: 2,
                elevation: 1,
              },
              addOrderTableSelectInner: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              },
              addOrderTableSelectText: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                fontWeight: '700',
                color: '#111827',
              },
              addOrderTableSelectArrow: {
                fontSize: 12,
                color: '#6B7280',
                marginTop: -1,
              },
              addOrderSendKitchenBlueBtn: {
                flex: 1.2,
                height: 48,
                borderRadius: 12,
                backgroundColor: '#2563EB',
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#2563EB',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.25,
                shadowRadius: 4,
                elevation: 3,
              },
              addOrderSendKitchenBlueText: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                fontWeight: '700',
                color: '#FFFFFF',
              },
              /* Dining Space Selection Sheet Styles */
              targetSheetOverlay: {
                flex: 1,
                backgroundColor: 'rgba(15, 23, 42, 0.5)',
                justifyContent: 'flex-end',
              },
              targetSheetBackdrop: {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
              },
              targetSheetContainer: {
                backgroundColor: '#FFFFFF',
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                height: '75%',
                paddingBottom: 28,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: -4 },
                shadowOpacity: 0.15,
                shadowRadius: 12,
                elevation: 12,
              },
              sheetHandleBar: {
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: '#E5E7EB',
                alignSelf: 'center',
                marginTop: 10,
                marginBottom: 6,
              },
              targetSheetHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingHorizontal: 20,
                paddingTop: 8,
                paddingBottom: 14,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              targetSheetTitle: {
                fontFamily: FONTS.bold,
                fontSize: 17,
                fontWeight: '700',
                color: '#111827',
              },
              targetSheetSub: {
                fontSize: 12,
                color: '#6B7280',
                marginTop: 2,
              },
              targetSheetCloseBtn: {
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: '#F3F4F6',
                alignItems: 'center',
                justifyContent: 'center',
              },
              targetSheetCloseIcon: {
                fontSize: 12,
                fontWeight: '700',
                color: '#4B5563',
              },
              targetFilterWrapper: {
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              targetFilterScroll: {
                flexDirection: 'row',
                gap: 8,
                paddingHorizontal: 20,
              },
              targetFilterChip: {
                paddingHorizontal: 16,
                paddingVertical: 7,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              },
              targetFilterChipActive: {
                borderColor: '#111827',
                borderWidth: 1.5,
                backgroundColor: '#FFFFFF',
              },
              targetFilterChipText: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '600',
                color: '#6B7280',
                letterSpacing: 0.2,
              },
              targetFilterChipTextActive: {
                color: '#111827',
                fontWeight: '700',
              },
              targetGridScroll: {
                flex: 1,
              },
              targetGridContainer: {
                paddingHorizontal: 20,
                paddingTop: 14,
                paddingBottom: 24,
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
              },
              spaceTile: {
                width: '48%',
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E5E7EB',
                borderRadius: 12,
                padding: 12,
                marginBottom: 12,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.03,
                shadowRadius: 2,
                elevation: 1,
              },
              spaceTileSelected: {
                borderColor: '#111827',
                borderWidth: 1.8,
                backgroundColor: '#F9FAFB',
              },
              spaceTileHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 4,
              },
              spaceTileNumber: {
                fontFamily: FONTS.bold,
                fontSize: 16,
                fontWeight: '700',
                color: '#111827',
              },
              spaceTileNumberSelected: {
                color: '#111827',
              },
              spaceTileRadioActive: {
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: '#111827',
                alignItems: 'center',
                justifyContent: 'center',
              },
              spaceTileCheck: {
                color: '#FFFFFF',
                fontSize: 11,
                fontWeight: '800',
              },
              spaceTileRadioInactive: {
                width: 20,
                height: 20,
                borderRadius: 10,
                borderWidth: 1.5,
                borderColor: '#D1D5DB',
              },
              spaceTileSection: {
                fontSize: 11,
                color: '#6B7280',
                fontWeight: '500',
                marginBottom: 10,
              },
              spaceTileFooter: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              spaceTileTag: {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 7,
                paddingVertical: 3,
                borderRadius: 6,
                backgroundColor: '#F3F4F6',
              },
              spaceTileTagVacant: {
                backgroundColor: '#ECFDF5',
              },
              spaceTileTagDining: {
                backgroundColor: '#FEF3C7',
              },
              spaceTileTagCalling: {
                backgroundColor: '#FEF2F2',
              },
              spaceTileDot: {
                width: 5,
                height: 5,
                borderRadius: 2.5,
              },
              spaceTileTagText: {
                fontSize: 10,
                fontWeight: '700',
                color: '#4B5563',
              },
              spaceTileTagTextVacant: {
                color: '#059669',
              },
              spaceTileTagTextDining: {
                color: '#B45309',
              },
              spaceTileTagTextCalling: {
                color: '#DC2626',
              },
              spaceTileTime: {
                fontSize: 10,
                color: '#9CA3AF',
                fontWeight: '500',
              },

              /* Drawer Overlay & Content */
              drawerOverlay: {
                flex: 1,
                backgroundColor: 'rgba(0,0,0,0.5)',
                justifyContent: 'flex-end',
              },
              drawerContainer: {
                backgroundColor: '#FFFFFF',
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                maxHeight: '90%',
                paddingBottom: 24,
              },
              drawerHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 16,
                borderBottomWidth: 1,
                borderBottomColor: '#E5E7EB',
              },
              drawerTableTitle: {
                fontFamily: FONTS.bold,
                fontSize: 18,
                fontWeight: '800',
                color: '#111827',
              },
              drawerSectionText: {
                fontSize: 12,
                color: '#6B7280',
              },
              drawerMetaSub: {
                fontSize: 11,
                color: '#9CA3AF',
                marginTop: 2,
              },
              drawerRoomCustomerCard: {
                marginHorizontal: 16,
                marginTop: 12,
                marginBottom: 4,
                backgroundColor: '#F0FDF4',
                borderWidth: 1,
                borderColor: '#BBF7D0',
                borderRadius: 10,
                padding: 12,
              },
              drawerRoomCustomerHeader: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              },
              drawerRoomCustomerBadge: {
                backgroundColor: '#DCFCE7',
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 4,
              },
              drawerRoomCustomerBadgeText: {
                fontFamily: FONTS.bold,
                fontSize: 9,
                fontWeight: '800',
                color: '#15803D',
                letterSpacing: 0.5,
              },
              drawerRoomCustomerVerified: {
                fontFamily: FONTS.medium,
                fontSize: 10,
                color: '#16A34A',
                fontWeight: '600',
              },
              drawerRoomCustomerBody: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              },
              drawerRoomCustomerLabel: {
                fontFamily: FONTS.regular,
                fontSize: 10,
                color: '#6B7280',
                marginBottom: 1,
              },
              drawerRoomCustomerPhone: {
                fontFamily: FONTS.bold,
                fontSize: 15,
                fontWeight: '800',
                color: '#14532D',
                letterSpacing: 0.4,
              },
              drawerRoomCallBtn: {
                backgroundColor: '#16A34A',
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 6,
                flexDirection: 'row',
                alignItems: 'center',
              },
              drawerRoomCallBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#FFFFFF',
              },
              drawerScroll: {
                paddingHorizontal: 16,
                maxHeight: 400,
              },
              drawerSectionHeading: {
                fontFamily: FONTS.bold,
                fontSize: 10.5,
                fontWeight: '700',
                color: '#6B7280',
                letterSpacing: 0.6,
                marginVertical: 10,
              },
              drawerOrderGroupCard: {
                borderWidth: 1,
                borderColor: '#E5E7EB',
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingTop: 8,
                paddingBottom: 6,
                marginBottom: 8,
                backgroundColor: '#FFFFFF',
              },
              drawerOrderGroupHeader: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingBottom: 6,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              drawerKotGuestPhone: {
                fontFamily: FONTS.medium,
                fontSize: 9.5,
                color: '#2563EB',
                marginTop: 1,
              },
              drawerOrderGroupTitle: {
                fontFamily: FONTS.bold,
                fontSize: 10.5,
                fontWeight: '700',
                color: '#374151',
                letterSpacing: 0.3,
              },
              kotFooterActionsRow: {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                marginTop: 4,
                marginBottom: 2,
              },
              kotCancelFooterBtn: {
                paddingVertical: 7,
                paddingHorizontal: 12,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: '#FECACA',
                backgroundColor: '#FEF2F2',
                alignItems: 'center',
              },
              kotCancelFooterText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#DC2626',
              },
              kotServeFooterBtn: {
                paddingVertical: 7,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: '#D1D5DB',
                backgroundColor: '#F9FAFB',
                alignItems: 'center',
              },
              kotServeFooterBtnReady: {
                borderColor: '#A7F3D0',
                backgroundColor: '#ECFDF5',
              },
              kotServeFooterText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#374151',
              },
              kotServeFooterTextReady: {
                color: '#065F46',
              },
              drawerItemRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 8,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              drawerItemName: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                color: '#111827',
              },
              drawerItemSub: {
                fontSize: 11,
                color: '#6B7280',
                marginTop: 1,
              },
              drawerItemTotal: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                color: '#111827',
              },
              itemRemoveCloseBtn: {
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: '#F3F4F6',
                borderWidth: 1,
                borderColor: '#E5E7EB',
                alignItems: 'center',
                justifyContent: 'center',
              },
              itemRemoveCloseIcon: {
                fontSize: 11,
                color: '#6B7280',
                fontWeight: '700',
                lineHeight: 13,
              },
              kotStatusTag: {
                paddingHorizontal: 4,
                paddingVertical: 1,
                borderRadius: 3,
                backgroundColor: '#FEF3C7',
              },
              kotStatusReady: {
                backgroundColor: '#DBEAFE',
              },
              kotStatusServed: {
                backgroundColor: '#D1FAE5',
              },
              kotStatusTagText: {
                fontSize: 8,
                fontWeight: '700',
                color: '#111827',
              },
              addExtraItemsBtn: {
                paddingVertical: 8,
                alignItems: 'center',
                borderWidth: 1,
                borderColor: '#E5E7EB',
                borderRadius: 6,
                marginTop: 8,
                borderStyle: 'dashed',
              },
              addExtraItemsText: {
                fontSize: 11,
                fontFamily: FONTS.bold,
                color: ACTIVE_BLUE,
              },
              discountSection: {
                marginTop: 8,
              },
              discountChip: {
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 4,
                backgroundColor: '#F3F4F6',
              },
              discountChipActive: {
                backgroundColor: '#111827',
              },
              discountChipText: {
                fontSize: 10,
                fontFamily: FONTS.bold,
                color: '#4B5563',
              },
              discountChipTextActive: {
                color: '#FFFFFF',
              },
              summaryBox: {
                backgroundColor: '#F9FAFB',
                borderRadius: 8,
                padding: 12,
                marginVertical: 12,
                gap: 6,
              },
              summaryRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              summaryLabel: {
                fontSize: 11.5,
                color: '#6B7280',
              },
              summaryVal: {
                fontSize: 12,
                color: '#111827',
                fontWeight: '600',
              },
              summaryGrandTotalRow: {
                borderTopWidth: 1,
                borderTopColor: '#E5E7EB',
                paddingTop: 8,
                marginTop: 4,
              },
              grandTotalLabel: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '800',
                color: '#111827',
              },
              grandTotalValue: {
                fontFamily: FONTS.bold,
                fontSize: 18,
                fontWeight: '800',
                color: ACTIVE_BLUE,
              },
              drawerFooterRow: {
                flexDirection: 'row',
                paddingHorizontal: 16,
                gap: 10,
                marginTop: 10,
              },
              transferBtn: {
                paddingVertical: 12,
                paddingHorizontal: 14,
                borderWidth: 1,
                borderColor: '#D1D5DB',
                borderRadius: 8,
                alignItems: 'center',
              },
              transferBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                color: '#374151',
              },
              settleBtn: {
                flex: 1,
                backgroundColor: ACTIVE_BLUE,
                paddingVertical: 12,
                borderRadius: 8,
                alignItems: 'center',
              },
              settleBtnText: {
                color: '#FFFFFF',
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '700',
                letterSpacing: 0.5,
              },

              /* Payment Modal */
              paymentContainer: {
                backgroundColor: '#FFFFFF',
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                maxHeight: '85%',
              },
              paymentTabsRow: {
                flexDirection: 'row',
                borderBottomWidth: 1,
                borderBottomColor: '#E5E7EB',
                backgroundColor: '#F9FAFB',
              },
              paymentTabBtn: {
                flex: 1,
                paddingVertical: 10,
                alignItems: 'center',
                borderBottomWidth: 2,
                borderBottomColor: 'transparent',
              },
              paymentTabBtnActive: {
                borderBottomColor: ACTIVE_BLUE,
                backgroundColor: '#FFFFFF',
              },
              paymentTabText: {
                fontSize: 10.5,
                fontFamily: FONTS.bold,
                color: '#6B7280',
              },
              paymentTabTextActive: {
                color: ACTIVE_BLUE,
              },
              denomChip: {
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 6,
                backgroundColor: '#F3F4F6',
                borderWidth: 1,
                borderColor: '#E5E7EB',
              },
              denomChipActive: {
                backgroundColor: ACTIVE_BLUE,
                borderColor: ACTIVE_BLUE,
              },
              denomChipText: {
                fontSize: 11,
                fontFamily: FONTS.bold,
                color: '#111827',
              },
              denomChipTextActive: {
                color: '#FFFFFF',
              },
              tenderInputBox: {
                marginTop: 6,
              },
              tenderInputLabel: {
                fontSize: 11,
                color: '#6B7280',
                marginBottom: 4,
              },
              tenderInput: {
                borderWidth: 1,
                borderColor: '#D1D5DB',
                borderRadius: 8,
                paddingHorizontal: 12,
                paddingVertical: 8,
                fontSize: 14,
                color: '#111827',
              },
              changeBox: {
                backgroundColor: '#ECFDF5',
                borderWidth: 1,
                borderColor: '#A7F3D0',
                borderRadius: 8,
                padding: 12,
                alignItems: 'center',
                marginTop: 4,
              },
              changeBoxShort: {
                backgroundColor: '#FEF2F2',
                borderColor: '#FECACA',
              },
              changeLabel: {
                fontSize: 9.5,
                fontFamily: FONTS.bold,
                color: '#059669',
                letterSpacing: 0.6,
              },
              changeAmount: {
                fontFamily: FONTS.bold,
                fontSize: 22,
                fontWeight: '800',
                color: '#059669',
                marginTop: 2,
              },
              changeAmountShort: {
                color: '#DC2626',
              },
              qrCodeBox: {
                width: 140,
                height: 140,
                backgroundColor: '#111827',
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                padding: 10,
              },
              qrInnerPattern: {
                width: '100%',
                height: '100%',
                backgroundColor: '#FFFFFF',
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
              },
              qrCodeEmoji: {
                fontSize: 32,
              },
              qrAmountText: {
                fontFamily: FONTS.bold,
                fontSize: 15,
                color: '#111827',
                marginTop: 4,
              },
              vpaText: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                color: '#111827',
              },
              upiHintText: {
                fontSize: 10.5,
                color: '#6B7280',
                textAlign: 'center',
              },
              roomFolioCard: {
                backgroundColor: '#EFF6FF',
                borderRadius: 8,
                padding: 12,
                borderWidth: 1,
                borderColor: '#BFDBFE',
                gap: 4,
              },
              roomFolioTitle: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                color: '#1E40AF',
              },
              roomFolioSub: {
                fontSize: 11,
                color: '#3B82F6',
              },
              roomFolioAmount: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                color: '#1E40AF',
                marginTop: 4,
              },
              splitGuestsLabel: {
                fontSize: 12,
                color: '#374151',
                fontWeight: '600',
              },
              paymentFooter: {
                padding: 16,
                borderTopWidth: 1,
                borderTopColor: '#E5E7EB',
              },
              finalSettleBtn: {
                backgroundColor: '#059669',
                paddingVertical: 12,
                borderRadius: 8,
                alignItems: 'center',
              },
              finalSettleBtnText: {
                color: '#FFFFFF',
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '700',
                letterSpacing: 0.5,
              },

              /* Thermal Receipt Preview */
              receiptOverlay: {
                flex: 1,
                backgroundColor: 'rgba(0,0,0,0.6)',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 20,
              },
              receiptContainer: {
                backgroundColor: '#FFFFFF',
                borderRadius: 12,
                width: '100%',
                maxWidth: 340,
                padding: 18,
                shadowColor: '#000000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.2,
                shadowRadius: 8,
                elevation: 8,
              },
              receiptHeader: {
                alignItems: 'center',
              },
              receiptBrand: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                fontWeight: '800',
                letterSpacing: 0.8,
                color: '#111827',
              },
              receiptSub: {
                fontSize: 10,
                color: '#6B7280',
                marginTop: 1,
              },
              receiptLic: {
                fontSize: 8.5,
                color: '#9CA3AF',
                marginTop: 1,
              },
              receiptDashed: {
                color: '#9CA3AF',
                fontSize: 10,
                letterSpacing: 2,
                marginVertical: 4,
                textAlign: 'center',
              },
              receiptMetaRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
              },
              receiptMetaText: {
                fontSize: 10,
                color: '#4B5563',
              },
              receiptSummary: {
                gap: 3,
                marginVertical: 4,
              },
              receiptRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
              },
              receiptLabel: {
                fontSize: 10,
                color: '#4B5563',
              },
              receiptVal: {
                fontSize: 10,
                color: '#111827',
                fontWeight: '600',
              },
              receiptGrandLabel: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '800',
                color: '#111827',
              },
              receiptGrandVal: {
                fontFamily: FONTS.bold,
                fontSize: 14,
                fontWeight: '800',
                color: '#111827',
              },
              receiptFooterText: {
                fontSize: 9,
                color: '#9CA3AF',
                textAlign: 'center',
                fontStyle: 'italic',
                marginVertical: 4,
              },
              receiptActionsRow: {
                flexDirection: 'row',
                gap: 6,
                marginTop: 12,
              },
              printBtn: {
                flex: 1,
                backgroundColor: '#111827',
                paddingVertical: 8,
                borderRadius: 6,
                alignItems: 'center',
              },
              printBtnText: {
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: '700',
              },
              waBtn: {
                flex: 1,
                backgroundColor: '#059669',
                paddingVertical: 8,
                borderRadius: 6,
                alignItems: 'center',
              },
              waBtnText: {
                color: '#FFFFFF',
                fontSize: 10,
                fontWeight: '700',
              },
              doneBtn: {
                backgroundColor: '#F3F4F6',
                paddingVertical: 8,
                paddingHorizontal: 12,
                borderRadius: 6,
                alignItems: 'center',
              },
              doneBtnText: {
                color: '#374151',
                fontSize: 10,
                fontWeight: '700',
              },

              /* Transfer Modal & Recon */
              transferContainer: {
                backgroundColor: '#FFFFFF',
                borderRadius: 12,
                padding: 16,
                marginHorizontal: 20,
                maxWidth: 420,
                width: '100%',
                alignSelf: 'center',
              },
              destChip: {
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 8,
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#D1D5DB',
              },
              destChipActive: {
                backgroundColor: '#111827',
                borderColor: '#111827',
              },
              destChipText: {
                fontSize: 12,
                fontFamily: FONTS.bold,
                color: '#374151',
              },
              destChipTextActive: {
                color: '#FFFFFF',
              },
              transferCancelBtn: {
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: '#D1D5DB',
              },
              transferCancelBtnText: {
                fontSize: 11,
                fontFamily: FONTS.bold,
                color: '#4B5563',
              },
              transferConfirmBtn: {
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 6,
                backgroundColor: ACTIVE_BLUE,
              },
              transferConfirmBtnText: {
                fontSize: 11,
                fontFamily: FONTS.bold,
                color: '#FFFFFF',
              },
              reconRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: 4,
              },
              reconLabel: {
                fontSize: 12,
                color: '#4B5563',
              },
              reconVal: {
                fontSize: 12,
                color: '#111827',
                fontWeight: '600',
              },

              /* Admin Menu View Styles for Biller */
              simpleMenuView: {
                paddingTop: 4,
              },
              menuHeaderRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
              },
              menuScreenTitle: {
                fontFamily: FONTS.bold,
                fontSize: 20,
                fontWeight: '700',
                color: '#111827',
              },
              addMenuHeaderBtn: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#2563EB',
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 8,
                shadowColor: '#2563EB',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.25,
                shadowRadius: 4,
                elevation: 3,
              },
              addMenuHeaderBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 13,
                fontWeight: '700',
                color: '#FFFFFF',
                letterSpacing: 0.2,
              },
              categoryChipsScroll: {
                flexDirection: 'row',
                gap: 8,
                paddingBottom: 14,
              },
              adminCategoryChip: {
                paddingHorizontal: 16,
                paddingVertical: 7,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: '#E5E7EB',
                backgroundColor: '#FFFFFF',
                alignItems: 'center',
                justifyContent: 'center',
              },
              adminCategoryChipActive: {
                borderColor: '#111827',
                borderWidth: 1.5,
              },
              adminCategoryChipText: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '600',
                color: '#6B7280',
                letterSpacing: 0.3,
              },
              adminCategoryChipTextActive: {
                color: '#111827',
                fontWeight: '700',
              },
              categoryGroupsList: {
                marginTop: 6,
                gap: 16,
              },
              categoryGroupBlock: {
                marginBottom: 6,
              },
              categoryHeaderRow: {
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                marginBottom: 10,
                paddingVertical: 2,
              },
              categoryHeaderTitle: {
                fontFamily: FONTS.bold,
                fontSize: 16,
                fontWeight: '700',
                color: '#111827',
              },
              categoryHeaderChevron: {
                fontSize: 16,
                fontWeight: '600',
                color: '#6B7280',
              },
              categoryItemsCard: {
                backgroundColor: '#FFFFFF',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: '#F3F4F6',
                overflow: 'hidden',
              },
              simpleMenuItemRow: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: 14,
                paddingHorizontal: 14,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              simpleMenuItemRowLast: {
                borderBottomWidth: 0,
              },
              simpleMenuItemInfo: {
                flex: 1,
                paddingRight: 14,
              },
              simpleMenuItemName: {
                fontFamily: FONTS.bold,
                fontSize: 15,
                fontWeight: '700',
                color: '#111827',
              },
              simpleMenuItemPrice: {
                fontFamily: FONTS.regular,
                fontSize: 13,
                color: '#6B7280',
                marginTop: 4,
              },
              simpleItemImageFrame: {
                width: 58,
                height: 58,
                borderRadius: 8,
                overflow: 'hidden',
                backgroundColor: '#F3F4F6',
              },
              simpleItemImage: {
                width: '100%',
                height: '100%',
              },

              /* Settings Screen Styles matching Admin */
              settingsViewBlock: {
                paddingTop: 4,
              },
              settingsHeaderRow: {
                marginBottom: 6,
              },
              settingsScreenTitle: {
                fontFamily: FONTS.bold,
                fontSize: 20,
                fontWeight: '700',
                color: '#111827',
              },
              settingsGroup: {
                marginTop: 12,
              },
              sectionTitleRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 6,
              },
              groupTitle: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#6B7280',
                letterSpacing: 0.6,
                marginBottom: 6,
              },
              planActiveBadge: {
                backgroundColor: '#ECFDF5',
                borderWidth: 1,
                borderColor: '#A7F3D0',
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderRadius: 3,
              },
              planActiveBadgeText: {
                fontFamily: FONTS.bold,
                fontSize: 9,
                fontWeight: '700',
                color: '#059669',
              },
              currentPlanCard: {
                backgroundColor: '#FFFFFF',
                borderRadius: 8,
                borderWidth: 1.5,
                borderColor: '#2563EB',
                padding: 14,
                shadowColor: '#2563EB',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.08,
                shadowRadius: 4,
                elevation: 2,
              },
              currentPlanTopRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
              },
              currentPlanTierName: {
                fontFamily: FONTS.bold,
                fontSize: 15,
                fontWeight: '700',
                color: '#111827',
              },
              currentPlanLimitText: {
                fontFamily: FONTS.regular,
                fontSize: 11,
                color: '#6B7280',
                marginTop: 2,
              },
              currentPlanPriceCol: {
                alignItems: 'flex-end',
              },
              currentPlanPriceText: {
                fontFamily: FONTS.bold,
                fontSize: 15,
                fontWeight: '700',
                color: '#2563EB',
              },
              currentPlanBillingText: {
                fontFamily: FONTS.regular,
                fontSize: 9,
                color: '#6B7280',
              },
              currentPlanDivider: {
                height: 1,
                backgroundColor: '#F3F4F6',
                marginVertical: 10,
              },
              currentPlanBottomRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              },
              currentPlanRenewsText: {
                fontFamily: FONTS.regular,
                fontSize: 11,
                color: '#6B7280',
              },
              currentPlanRenewsBold: {
                fontFamily: FONTS.bold,
                color: '#111827',
                fontWeight: '700',
              },
              currentPlanUsageText: {
                fontFamily: FONTS.regular,
                fontSize: 10,
                color: '#059669',
                marginTop: 2,
              },
              upgradeBtnChip: {
                backgroundColor: '#2563EB',
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 4,
              },
              upgradeBtnChipText: {
                fontFamily: FONTS.bold,
                fontSize: 10,
                fontWeight: '700',
                color: '#FFFFFF',
                letterSpacing: 0.5,
              },
              settingsCard: {
                backgroundColor: '#FFFFFF',
                borderWidth: 1,
                borderColor: '#E5E7EB',
                borderRadius: 8,
                paddingHorizontal: 14,
              },
              settingRow: {
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 12,
                borderBottomWidth: 1,
                borderBottomColor: '#F3F4F6',
              },
              settingKey: {
                fontFamily: FONTS.bold,
                fontSize: 11,
                fontWeight: '700',
                color: '#4B5563',
                letterSpacing: 0.4,
              },
              settingVal: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '700',
                color: '#111827',
              },
              printerStatus: {
                fontFamily: FONTS.regular,
                fontSize: 11,
                color: '#6B7280',
                marginTop: 2,
              },
              printerTestBtn: {
                borderWidth: 1,
                borderColor: '#93C5FD',
                backgroundColor: '#EFF6FF',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 4,
              },
              printerTestText: {
                fontFamily: FONTS.bold,
                fontSize: 10,
                fontWeight: '700',
                color: '#2563EB',
              },
              toggleBtn: {
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 4,
              },
              toggleOn: {
                backgroundColor: '#EFF6FF',
                borderWidth: 1,
                borderColor: '#93C5FD',
              },
              toggleOff: {
                backgroundColor: '#F3F4F6',
                borderWidth: 1,
                borderColor: '#D1D5DB',
              },
              toggleText: {
                fontFamily: FONTS.bold,
                fontSize: 10,
                fontWeight: '700',
              },
              toggleTextOn: {
                color: '#2563EB',
              },
              toggleTextOff: {
                color: '#6B7280',
              },
              logoutSection: {
                marginTop: 20,
                paddingBottom: 10,
              },
              logoutFullBtn: {
                backgroundColor: '#FEF2F2',
                borderWidth: 1,
                borderColor: '#FECACA',
                paddingVertical: 12,
                borderRadius: 8,
                alignItems: 'center',
              },
              logoutFullBtnText: {
                fontFamily: FONTS.bold,
                fontSize: 12,
                fontWeight: '700',
                color: '#DC2626',
                letterSpacing: 0.6,
              },
            });
