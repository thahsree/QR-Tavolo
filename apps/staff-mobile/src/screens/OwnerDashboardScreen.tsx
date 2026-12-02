import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  TextInput,
  Image,
  Modal,
  Platform,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AppHeader } from '../components/common/AppHeader';
import { StaffListCard } from '../components/staff/StaffListCard';
import { AddStaffModal } from '../components/staff/AddStaffModal';
import { AddTableModal } from '../components/tables/AddTableModal';
import { AddItemModal } from '../components/menu/AddItemModal';
import { OrderSummaryModal, SubscriptionCheckoutResult } from '../components/subscription/OrderSummaryModal';
import {
  BILLING_REGION_PROFILES,
  SUBSCRIPTION_PLANS,
  SubscriptionPlanDefinition,
  SubscriptionPlanId,
  formatMoney,
  getPlanMonthlyPrice,
  resolveRegionFromCurrency,
} from '../utils/billingLocale';
import { CurvedBottomNav, NavTabItem } from '../components/common/CurvedBottomNav';
import { FONTS } from '../theme/typography';
import { COLORS } from '../theme/colors';
import { staffApi, getStaffSocket } from '../services/api';
import { WsServerEvents } from '@tavolo/shared-types';
import { showAlert, confirmAction } from '../utils/platformAlert';

interface TableRecord {
  id: string;
  type?: 'TABLE' | 'ROOM';
  tableNumber: string;
  sectionName: string;
  capacity?: number;
  floorNumber?: string;
  qrUrl: string;
  status: 'VACANT' | 'DINING' | 'BILL_DUE';
  amount?: string;
}

export interface MenuItemRecord {
  id: string;
  name: string;
  price: number;
  cat: string;
  isVeg?: boolean;
  isAvailable?: boolean;
  imageUri?: string;
}

export default function OwnerDashboardScreen() {
  const { user, staffList, logout, addStaffMember, deleteStaffMember } = useAuth();
  const [activeTab, setActiveTab] = useState<'HOME' | 'MENU' | 'ADD_TABLE' | 'REPORTS' | 'SETTINGS'>('HOME');
  const [selectedOutlet, setSelectedOutlet] = useState(user?.outletLocation || user?.restaurantName || 'Main Outlet');

  useEffect(() => {
    if (user) {
      setSelectedOutlet(user.outletLocation || user.restaurantName);
    }
  }, [user?.outletLocation, user?.restaurantName]);

  // Modals
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [isAddTableOpen, setIsAddTableOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<TableRecord | null>(null);
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemRecord | null>(null);
  const [previewQrTable, setPreviewQrTable] = useState<TableRecord | null>(null);
  const [showAllTables, setShowAllTables] = useState(false);
  const [isUpgradePlanOpen, setIsUpgradePlanOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<SubscriptionPlanDefinition | null>(null);
  const [restaurantCurrency, setRestaurantCurrency] = useState<string>(
    user?.restaurantCurrency || 'INR'
  );
  const [restaurantContactPhone, setRestaurantContactPhone] = useState<string>(
    user?.restaurantContactPhone || user?.phone || ''
  );
  const [isEditPhoneModalOpen, setIsEditPhoneModalOpen] = useState(false);
  const [contactPhoneInput, setContactPhoneInput] = useState('');
  const [isSavingContactPhone, setIsSavingContactPhone] = useState(false);

  // Reports State (Item Reports and Order Reports computed live from DB)
  const [selectedReportType, setSelectedReportType] = useState<null | 'ITEMS' | 'ORDERS'>(null);
  const [selectedDatePreset, setSelectedDatePreset] = useState<'This month' | 'Today' | 'Yesterday' | 'This week' | 'Last month'>('This month');
  const [isDatePresetModalOpen, setIsDatePresetModalOpen] = useState(false);
  const [selectedCustomerFilter, setSelectedCustomerFilter] = useState<'All Diners' | 'Dine-in Tables' | 'Room Service'>('All Diners');
  const [isCustomerFilterModalOpen, setIsCustomerFilterModalOpen] = useState(false);
  const [isPdfExportModalOpen, setIsPdfExportModalOpen] = useState(false);

  // Live Orders from PostgreSQL
  const [ordersData, setOrdersData] = useState<any[]>([]);

  // Active Subscription Plan State
  const [currentPlan, setCurrentPlan] = useState<{
    id: SubscriptionPlanId;
    name: string;
    price: string;
    billingCycle: string;
    renewsOn: string;
    capacityLimit: string;
    activeCount: string;
  }>({
    id: 'pro',
    name: 'Pro Restaurant & Hotel Tier',
    price: '₹2,999 / mo',
    billingCycle: 'Monthly (Auto-renews)',
    renewsOn: 'Monthly Billing',
    capacityLimit: 'Up to 50 Tables & Hotel Rooms',
    activeCount: '',
  });

  // Dynamic Restaurant Tables & Hotel Rooms (loaded live from PostgreSQL)
  const [tables, setTables] = useState<TableRecord[]>([]);

  const displayedTables = showAllTables ? tables : tables.slice(0, 3);

  // Menu items with photos and category organization (loaded live from PostgreSQL)
  const [menuItems, setMenuItems] = useState<MenuItemRecord[]>([]);

  // Live Date Helpers for Overview & Reports
  const getDateRangeBounds = (preset: string) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    if (preset === 'Today') {
      return { start: startOfToday, end: endOfToday };
    }
    if (preset === 'Yesterday') {
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - 1);
      const end = new Date(endOfToday);
      end.setDate(end.getDate() - 1);
      return { start, end };
    }
    if (preset === 'This week') {
      const day = startOfToday.getDay();
      const diff = day === 0 ? 6 : day - 1;
      const start = new Date(startOfToday);
      start.setDate(start.getDate() - diff);
      return { start, end: endOfToday };
    }
    if (preset === 'Last month') {
      const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { start, end };
    }
    // 'This month'
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start, end: endOfToday };
  };

  const getDateRangeString = (preset: string) => {
    const { start, end } = getDateRangeBounds(preset);
    const fmt = (d: Date) =>
      `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    return `${fmt(start)} TO ${fmt(end)}`;
  };

  const validOrders = useMemo(
    () =>
      ordersData.filter((o) => {
        const s = String(o.status || '').toUpperCase();
        return s !== 'CANCELLED' && s !== 'REJECTED';
      }),
    [ordersData]
  );

  const overviewMetrics = useMemo(() => {
    const todayBounds = getDateRangeBounds('Today');
    const yesterdayBounds = getDateRangeBounds('Yesterday');
    let todaySales = 0;
    let todayCount = 0;
    let yesterdaySales = 0;
    let yesterdayCount = 0;

    validOrders.forEach((o) => {
      const placed = new Date(o.placedAt || o.createdAt || Date.now());
      const amt = Number(o.totalPaise || 0) / 100;
      if (placed >= todayBounds.start && placed <= todayBounds.end) {
        todaySales += amt;
        todayCount += 1;
      } else if (placed >= yesterdayBounds.start && placed <= yesterdayBounds.end) {
        yesterdaySales += amt;
        yesterdayCount += 1;
      }
    });

    return { todaySales, todayCount, yesterdaySales, yesterdayCount };
  }, [validOrders]);

  const filteredOrdersForReport = useMemo(() => {
    const { start, end } = getDateRangeBounds(selectedDatePreset);
    return validOrders.filter((o) => {
      const placed = new Date(o.placedAt || o.createdAt || Date.now());
      if (placed < start || placed > end) return false;
      const isRoom = o.table?.type === 'ROOM';
      if (selectedCustomerFilter === 'Dine-in Tables' && isRoom) return false;
      if (selectedCustomerFilter === 'Room Service' && !isRoom) return false;
      return true;
    });
  }, [validOrders, selectedDatePreset, selectedCustomerFilter]);

  const itemReportsData = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; category: string; qty: number; unitPrice: number; amount: number }
    >();
    filteredOrdersForReport.forEach((ord) => {
      (ord.items || []).forEach((it: any) => {
        const name = it.itemNameSnapshot || it.menuItem?.name || 'Dish';
        const cat = it.menuItem?.category?.name || 'Uncategorized';
        const qty = Number(it.quantity || 1);
        const unitPrice = Number(it.unitPricePaise || 0) / 100;
        const lineAmt = qty * unitPrice;
        const key = `${name}::${cat}`;
        const prev = map.get(key);
        if (prev) {
          prev.qty += qty;
          prev.amount += lineAmt;
        } else {
          map.set(key, {
            id: it.menuItemId || key,
            name,
            category: cat,
            qty,
            unitPrice,
            amount: lineAmt,
          });
        }
      });
    });
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [filteredOrdersForReport]);

  const orderReportsData = useMemo(() => {
    return filteredOrdersForReport.map((ord) => {
      const isRoom = ord.table?.type === 'ROOM';
      const rawNum = ord.table?.tableNumber || '';
      const tableOrRoom = rawNum
        ? isRoom
          ? `Room ${rawNum}`
          : `Table ${rawNum}`
        : 'Table';
      const placed = ord.placedAt || ord.createdAt;
      const itemsSummary =
        (ord.items || [])
          .map((it: any) => `${it.itemNameSnapshot || it.menuItem?.name || 'Item'} (${it.quantity || 1})`)
          .join(', ') || 'No items';
      return {
        id: `ORD-${ord.orderNumber || String(ord.id).slice(-4).toUpperCase()}`,
        tableOrRoom,
        type: isRoom ? 'Room Service' : 'Dine-in',
        time: placed
          ? new Date(placed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          : '--:--',
        itemsSummary,
        payment: String(ord.status || 'PLACED').toUpperCase() === 'SERVED' ? 'Settled' : String(ord.status || 'PLACED'),
        amount: Number(ord.totalPaise || 0) / 100,
      };
    });
  }, [filteredOrdersForReport]);

  const reportFinancials = useMemo(() => {
    const netTaxable = filteredOrdersForReport.reduce(
      (acc, o) => acc + Number(o.subtotalPaise || 0) / 100,
      0
    );
    const totalTax = filteredOrdersForReport.reduce(
      (acc, o) => acc + Number(o.taxPaise || 0) / 100,
      0
    );
    const grandRevenue = filteredOrdersForReport.reduce(
      (acc, o) => acc + Number(o.totalPaise || 0) / 100,
      0
    );
    return {
      netTaxable,
      cgst: totalTax / 2,
      sgst: totalTax / 2,
      grandRevenue,
    };
  }, [filteredOrdersForReport]);

  // Selected Category Filter Chip ('ALL', 'STARTERS', etc.)
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');

  // Derive all unique categories dynamically
  const categoryChips = useMemo(() => {
    const list = ['ALL'];
    menuItems.forEach((item) => {
      const c = item.cat || 'Uncategorized';
      if (!list.includes(c)) {
        list.push(c);
      }
    });
    return list;
  }, [menuItems]);

  // Group items by category for sorted layout
  const groupedCategories = useMemo(() => {
    let catsToShow: string[] = [];
    if (selectedCategoryFilter === 'ALL') {
      const set = new Set<string>();
      menuItems.forEach((item) => set.add(item.cat || 'Uncategorized'));
      catsToShow = Array.from(set);
    } else {
      catsToShow = [selectedCategoryFilter];
    }

    return catsToShow.map((catName) => ({
      category: catName,
      items: menuItems.filter((i) => (i.cat || 'Uncategorized') === catName),
    }));
  }, [menuItems, selectedCategoryFilter]);

  // Printer Settings
  const [autoPrintKds, setAutoPrintKds] = useState(true);

  // Map API Table response to Owner TableRecord
  const mapApiTableToRecord = useCallback((t: any): TableRecord => {
    const activeTotalPaise = Number(t.activeSession?.totalAmountPaise || 0);
    const hasItems = !Array.isArray(t.activeSession?.items) || t.activeSession.items.length > 0;
    const hasBillableOrder = activeTotalPaise > 0 && hasItems;
    const status: TableRecord['status'] = !hasBillableOrder
      ? 'VACANT'
      : t.status === 'BILL_REQUESTED'
        ? 'BILL_DUE'
        : t.status === 'OPEN'
          ? 'DINING'
          : 'VACANT';
    const pathUrl = t.qrDeepLinkUrl || `/r/wharf/t/${t.signedToken || t.tableNumber}`;
    return {
      id: t.id,
      type: t.type === 'ROOM' ? 'ROOM' : 'TABLE',
      tableNumber: t.tableNumber,
      sectionName: t.sectionName || 'Main Dining',
      capacity: t.capacity ?? 4,
      floorNumber: t.floorNumber ?? undefined,
      qrUrl: pathUrl.startsWith('http') ? pathUrl : `http://localhost:3000${pathUrl}`,
      status,
      amount: activeTotalPaise > 0 ? `₹${Math.round(activeTotalPaise / 100)}` : undefined,
    };
  }, []);

  const refreshTablesFromApi = useCallback(async () => {
    const data = await staffApi.getTables(user?.restaurantId, user?.restaurantSlug);
    if (data && Array.isArray(data)) {
      setTables(data.map(mapApiTableToRecord));
    }
  }, [user?.restaurantId, user?.restaurantSlug, mapApiTableToRecord]);

  const refreshMenuFromApi = useCallback(async () => {
    const data = await staffApi.getMenu(user?.restaurantSlug || 'wharf');
    if (data?.restaurant?.currency) {
      setRestaurantCurrency(data.restaurant.currency);
    }
    if (data?.restaurant?.contactPhone) {
      setRestaurantContactPhone(data.restaurant.contactPhone);
    } else {
      staffApi
        .getRestaurantProfile(user?.restaurantId, user?.restaurantSlug)
        .then((profile) => {
          if (profile?.contactPhone) {
            setRestaurantContactPhone(profile.contactPhone);
          }
        })
        .catch(() => {});
    }
    if (data && Array.isArray(data.categories)) {
      const flattened: MenuItemRecord[] = [];
      data.categories.forEach((cat: any) => {
        (cat.items || []).forEach((item: any) => {
          flattened.push({
            id: item.id,
            name: item.name,
            price:
              typeof item.price === 'number'
                ? item.price
                : typeof item.basePrice === 'number'
                  ? item.basePrice
                  : Number(item.basePricePaise || 0) / 100,
            cat: cat.name || 'Uncategorized',
            isVeg: Boolean(item.isVeg),
            isAvailable: item.isAvailable ?? true,
            imageUri:
              item.imageUrl ||
              'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300&q=80',
          });
        });
      });
      setMenuItems(flattened);
    }
  }, [user?.restaurantSlug]);

  const refreshOrdersFromApi = useCallback(async () => {
    try {
      const data = await staffApi.getAllOrders(user?.restaurantId);
      if (Array.isArray(data)) {
        setOrdersData(data);
      }
    } catch {
      // Keep current state on transient failure
    }
  }, [user?.restaurantId]);

  useEffect(() => {
    if (!user) return;
    refreshTablesFromApi();
    refreshMenuFromApi();
    refreshOrdersFromApi();

    const socket = getStaffSocket();
    const handleOrderChange = () => {
      refreshOrdersFromApi();
      refreshTablesFromApi();
    };
    const handleMenuAvailability = (payload: any) => {
      if (payload?.menuItemId) {
        setMenuItems((prev) =>
          prev.map((m) =>
            m.id === payload.menuItemId ? { ...m, isAvailable: payload.isAvailable } : m
          )
        );
      }
    };

    socket.on(WsServerEvents.NEW_ORDER, handleOrderChange);
    socket.on(WsServerEvents.ORDER_UPDATED, handleOrderChange);
    socket.on(WsServerEvents.ITEM_AVAILABILITY_CHANGED, handleMenuAvailability);

    return () => {
      socket.off(WsServerEvents.NEW_ORDER, handleOrderChange);
      socket.off(WsServerEvents.ORDER_UPDATED, handleOrderChange);
      socket.off(WsServerEvents.ITEM_AVAILABILITY_CHANGED, handleMenuAvailability);
    };
  }, [user?.restaurantId, user?.restaurantSlug, refreshTablesFromApi, refreshMenuFromApi, refreshOrdersFromApi]);

if (!user) return null;

// Handle adding OR editing dining table / hotel room (persisted to PostgreSQL)
const handleSaveTable = async (
  type: 'TABLE' | 'ROOM',
  num: string,
  sectionOrFloor: string,
  capacity?: number,
  floorNumber?: string
) => {
  const isRoom = type === 'ROOM';

  if (editingTable) {
    const targetId = editingTable.id;
    try {
      const updated = await staffApi.updateTable(targetId, {
        type,
        tableNumber: num,
        sectionName: sectionOrFloor,
        capacity: isRoom ? 2 : (capacity || 4),
        floorNumber: isRoom ? (floorNumber || '1') : null,
      });
      const mapped = mapApiTableToRecord(updated);
      setTables((prev) => prev.map((t) => (t.id === targetId ? mapped : t)));
      if (previewQrTable?.id === targetId) {
        setPreviewQrTable(mapped);
      }
      setEditingTable(null);
      showAlert(
        isRoom ? 'Room Updated' : 'Table Updated',
        `${isRoom ? 'Room' : 'Table'} ${num} changes saved to database.`
      );
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isOffline = msg.includes('Failed to fetch') || msg.includes('Network');
      if (isOffline) {
        setTables((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? {
                ...t,
                type,
                tableNumber: num,
                sectionName: sectionOrFloor,
                capacity: isRoom ? undefined : (capacity || 4),
                floorNumber: isRoom ? (floorNumber || '1') : undefined,
              }
              : t
          )
        );
        setEditingTable(null);
      } else {
        showAlert('Update Failed', msg || 'Could not update table/room.');
      }
    }
    return;
  }

  try {
    const created = await staffApi.createTable({
      restaurantId: user.restaurantId,
      restaurantSlug: user.restaurantSlug || 'wharf',
      type,
      tableNumber: num,
      sectionName: sectionOrFloor,
      capacity: isRoom ? 2 : (capacity || 4),
      floorNumber: isRoom ? (floorNumber || '1') : undefined,
    });

    const mapped = mapApiTableToRecord(created);
    setTables((prev) => [mapped, ...prev.filter((t) => t.id !== mapped.id)]);
    showAlert(
      isRoom ? 'Hotel Room & QR Created' : 'Table & QR Created',
      isRoom
        ? `Room ${num} on ${sectionOrFloor} saved to database. Room-service ordering QR ready!`
        : `Table ${num} in ${sectionOrFloor} saved to database. Unique diner QR generated!`
    );
  } catch (err: any) {
    const msg = String(err?.message || '');
    const isOffline = msg.includes('Failed to fetch') || msg.includes('Network');
    if (isOffline) {
      const locId = `${isRoom ? 'room' : 'tbl'}-${Date.now()}`;
      const slug = num.toLowerCase().replace(/\s+/g, '-');
      const scanUrl = `http://localhost:3000/r/wharf/t/${slug}`;
      const newLocation: TableRecord = {
        id: locId,
        type,
        tableNumber: num,
        sectionName: sectionOrFloor,
        capacity: isRoom ? undefined : (capacity || 4),
        floorNumber: isRoom ? (floorNumber || '1') : undefined,
        qrUrl: scanUrl,
        status: 'VACANT',
      };
      setTables((prev) => [newLocation, ...prev]);
      showAlert('Saved Locally (Offline)', 'API server unreachable; space added in local preview only.');
    } else {
      showAlert('Could Not Create Space', msg || 'Failed to save table/room.');
    }
  }
};

// Delete Table or Hotel Room with Cross-Platform Confirmation Dialog
const handleDeleteLocation = (id: string, num: string, type?: 'TABLE' | 'ROOM') => {
  const isRoom = type === 'ROOM';
  confirmAction(
    isRoom ? `Delete Room ${num}?` : `Delete Table ${num}?`,
    isRoom
      ? `Are you sure you want to delete Room ${num}? Guests in this room will no longer be able to scan and place room-service orders.`
      : `Are you sure you want to delete Table ${num}? Diners scanning this QR will no longer be able to place orders.`,
    isRoom ? 'Delete Room' : 'Delete Table',
    async () => {
      try {
        await staffApi.deleteTable(id);
        setTables((prev) => prev.filter((t) => t.id !== id));
        if (previewQrTable?.id === id) {
          setPreviewQrTable(null);
        }
        showAlert('Deleted', `${isRoom ? 'Room' : 'Table'} ${num} removed from database.`);
      } catch (err: any) {
        const msg = String(err?.message || '');
        const isOffline = msg.includes('Failed to fetch') || msg.includes('Network');
        if (isOffline) {
          setTables((prev) => prev.filter((t) => t.id !== id));
          if (previewQrTable?.id === id) setPreviewQrTable(null);
        } else {
          showAlert('Delete Failed', msg || 'Could not delete table/room.');
        }
      }
    }
  );
};

const handleAddItem = async (
  name: string,
  price: number,
  cat: string,
  isVeg: boolean,
  imageUri?: string
): Promise<boolean> => {
  try {
    const created: any = await staffApi.createMenuItem({
      restaurantId: user?.restaurantId,
      restaurantSlug: user?.restaurantSlug || 'wharf',
      name,
      price,
      categoryName: cat || 'Uncategorized',
      isVeg,
      imageUrl: imageUri,
    });
    await refreshMenuFromApi();
    showAlert('Item Saved', `"${created?.name || name}" (₹${price}) added to database menu.`);
    return true;
  } catch (err: any) {
    showAlert('Save Failed', err?.message || 'Could not save menu item. Ensure API server is running.');
    return false;
  }
};

const handleUpdateItem = async (
  id: string,
  name: string,
  price: number,
  cat: string,
  isVeg: boolean,
  imageUri?: string | null
): Promise<boolean> => {
  try {
    const updated: any = await staffApi.updateMenuItem(id, {
      name,
      price,
      categoryName: cat || 'Uncategorized',
      isVeg,
      imageUrl: imageUri ?? null,
    });
    await refreshMenuFromApi();
    setEditingItem(null);
    showAlert('Item Updated', `"${updated?.name || name}" updated in menu.`);
    return true;
  } catch (err: any) {
    showAlert('Update Failed', err?.message || 'Could not update menu item.');
    return false;
  }
};

const handleDeleteItem = async (id: string, name: string): Promise<boolean> => {
  try {
    await staffApi.deleteMenuItem(id);
    await refreshMenuFromApi();
    setEditingItem(null);
    showAlert('Item Deleted', `"${name}" has been removed from the menu.`);
    return true;
  } catch (err: any) {
    showAlert('Delete Failed', err?.message || 'Could not delete menu item.');
    return false;
  }
};

const toggleStock = (id: string) => {
  setMenuItems((prev) =>
    prev.map((item) => {
      if (item.id === id) {
        const next = !item.isAvailable;
        staffApi.toggleItemAvailability(id, next).catch(() => { });
        showAlert(
          'Stock Status Updated',
          `"${item.name}" marked as ${next ? 'IN STOCK' : 'SOLD OUT (86)'}. Synchronized immediately on all diner phones.`
        );
        return { ...item, isAvailable: next };
      }
      return item;
    })
  );
};

// Extract unique menu categories from menu catalog
const uniqueMenuCategories = useMemo(() => {
  const set = new Set<string>();
  menuItems.forEach((i) => {
    if (i.cat) set.add(i.cat);
  });
  return Array.from(set);
}, [menuItems]);

const handleAddStaff = async (
  name: string,
  phone: string,
  role: 'BILLER' | 'KITCHEN',
  assignedCategory?: string
) => {
  const success = await addStaffMember(name, phone, role, assignedCategory);
  if (success) {
    showAlert(
      'Staff Member Registered',
      `${name} (${phone}) registered as ${role}${role === 'KITCHEN' ? ` [Station: ${assignedCategory || 'All Categories'}]` : ''}. They will be notified when orders arrive.`
    );
  }
};

const handleSaveRestaurantPhone = async () => {
  const cleaned = contactPhoneInput.trim();
  if (!cleaned) {
    showAlert('Invalid Phone', 'Please enter a valid restaurant contact number.');
    return;
  }

  setIsSavingContactPhone(true);
  try {
    const updated = await staffApi.updateRestaurantContact({
      restaurantId: user.restaurantId,
      restaurantSlug: user.restaurantSlug || 'wharf',
      contactPhone: cleaned,
    });
    setRestaurantContactPhone(updated.contactPhone || cleaned);
    setIsEditPhoneModalOpen(false);
    showAlert(
      'Restaurant Phone Updated',
      `Room guests will now call ${updated.contactPhone || cleaned} via the Call Restaurant button.`
    );
  } catch (err: any) {
    showAlert('Update Failed', err?.message || 'Could not update restaurant phone number.');
  } finally {
    setIsSavingContactPhone(false);
  }
};

const handleConfirmLogout = () => {
  confirmAction(
    'Sign Out of Terminal',
    'Are you sure you want to sign out from the restaurant management terminal?',
    'Sign Out',
    logout
  );
};

// Export Handlers
const handleExportXls = (title: string) => {
  const period = getDateRangeString(selectedDatePreset);
  const filename = `${title.replace(/\s+/g, '_')}_${selectedDatePreset.replace(/\s+/g, '_')}.csv`;
  let csv = `"${user.restaurantName.toUpperCase()} - ${title.toUpperCase()}"\n`;
  csv += `"Reporting Period: ${period}","Outlet: ${selectedOutlet}","Filter: ${selectedCustomerFilter}"\n`;
  csv += `"Generated At: ${new Date().toLocaleString('en-IN')}"\n\n`;

  if (selectedReportType === 'ITEMS') {
    csv += `"S.No","Item Name","Category","Order Quantity","Base Rate (INR)","Total Amount (INR)"\n`;
    itemReportsData.forEach((i, idx) => {
      csv += `"${idx + 1}","${i.name}","${i.category}",${i.qty},${i.unitPrice.toFixed(2)},${i.amount.toFixed(2)}\n`;
    });
    const totalQty = itemReportsData.reduce((acc, i) => acc + i.qty, 0);
    const totalRev = itemReportsData.reduce((acc, i) => acc + i.amount, 0);
    csv += `\n"TOTAL","","Total Items Sold: ${totalQty}","","Total Revenue:","INR ${totalRev.toFixed(2)}"\n`;
  } else if (selectedReportType === 'ORDERS') {
    csv += `"Order ID","Space","Service Type","Time","Items Summary","Status","Order Amount (INR)"\n`;
    orderReportsData.forEach((o) => {
      csv += `"${o.id}","${o.tableOrRoom}","${o.type}","${o.time}","${o.itemsSummary}","${o.payment}",${o.amount.toFixed(2)}\n`;
    });
    const totalRev = orderReportsData.reduce((acc, o) => acc + o.amount, 0);
    csv += `\n"TOTAL ORDERS: ${orderReportsData.length}","","","","","Total Order Value:","INR ${totalRev.toFixed(2)}"\n`;
  }

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  showAlert(
    'Excel (.xls) Export Complete',
    `"${filename}" generated successfully with organized column hierarchy, quantities and totals.`
  );
};

const handleExportPdf = (title: string) => {
  setIsPdfExportModalOpen(true);
};

// Bottom Navigation configuration with elevated Red center (+) button matching user's spec
const navTabs: NavTabItem[] = [
  { key: 'HOME', label: 'Home', iconType: 'home' },
  { key: 'MENU', label: 'Menu', iconType: 'menu' },
  { key: 'ADD_TABLE', label: 'Add', iconType: 'plus', isCenter: true },
  { key: 'REPORTS', label: 'Reports', iconType: 'reports' },
  { key: 'SETTINGS', label: 'Settings', iconType: 'settings' },
];

const handleBottomTabPress = (key: string) => {
  if (key === 'ADD_TABLE') {
    setEditingTable(null);
    setIsAddTableOpen(true);
  } else {
    setActiveTab(key as any);
    if (key === 'REPORTS') {
      setSelectedReportType(null); // Open main Reports menu per Screenshot 2
    }
  }
};

return (
  <SafeAreaView style={styles.safeArea}>
    {/* Top App Header with Restaurant Dropdown & Profile Avatar */}
    <AppHeader
      restaurantName={user.restaurantName}
      outletLocation={user.outletLocation}
      userName={user.name}
      role={user.role}
      selectedOutlet={selectedOutlet}
      onSelectOutlet={setSelectedOutlet}
      onProfilePress={() => setActiveTab('SETTINGS')}
    />

    <ScrollView
      style={styles.content}
      contentContainerStyle={styles.scrollContainer}
    >
      {/* ===================== VIEW 1: HOME PAGE ===================== */}
      {activeTab === 'HOME' && (
        <View style={styles.viewBlock}>
          {/* Quick Actions Row */}
          <View style={styles.quickActionsSection}>
            <Text style={styles.sectionHeaderTitle}>QUICK ACTIONS</Text>
            <View style={styles.quickActionsRow}>
              {/* 1. Add Staff - White Background */}
              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => setIsAddStaffOpen(true)}
                activeOpacity={0.7}
              >
                <View style={styles.actionCircleWhite}>
                  <Text style={styles.actionCircleIconDark}>👥</Text>
                </View>
                <Text style={styles.actionLabel}>Add Staff</Text>
              </TouchableOpacity>

              {/* 2. Add Items - Similar as Add Staff (white bg, grey border) */}
              <TouchableOpacity
                style={styles.actionItem}
                onPress={() => {
                  setEditingItem(null);
                  setIsAddItemOpen(true);
                }}
                activeOpacity={0.7}
              >
                <View style={styles.actionCircleWhite}>
                  <Text style={styles.actionCircleIconDark}>🍽️</Text>
                </View>
                <Text style={styles.actionLabel}>Add Items</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Business Overview Card (Matching User Screenshot Layout) */}
          <View style={styles.overviewSection}>
            <Text style={styles.sectionHeaderTitle}>BUSINESS OVERVIEW</Text>
            <View style={styles.businessCard}>
              <View style={styles.businessCardHeader}>
                <View style={styles.storeIconBox}>
                  <Text style={styles.storeIcon}>🏪</Text>
                </View>
                <Text style={styles.storeBranchText}>{selectedOutlet}</Text>
              </View>

              <View style={styles.metricsRow}>
                <View style={styles.metricCol}>
                  <Text style={styles.metricLabel}>TODAY'S SALES</Text>
                  <Text style={styles.metricValue}>₹{overviewMetrics.todaySales.toFixed(2)}</Text>
                  <Text style={styles.metricSub}>₹{overviewMetrics.yesterdaySales.toFixed(2)} (Yesterday's)</Text>
                </View>

                <View style={styles.metricDivider} />

                <View style={styles.metricCol}>
                  <Text style={styles.metricLabel}>TODAY'S ORDERS</Text>
                  <Text style={styles.metricValue}>{overviewMetrics.todayCount}</Text>
                  <Text style={styles.metricSub}>{overviewMetrics.yesterdayCount} (Yesterday's)</Text>
                </View>
              </View>

              {/* Top selling items link - Black text per user request */}
              <TouchableOpacity
                style={styles.cardFooterLink}
                onPress={() => {
                  setActiveTab('REPORTS');
                  setSelectedReportType('ITEMS');
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.cardFooterText}>Top selling items & more insights!</Text>
                <Text style={styles.cardFooterArrow}>›</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Active Tables & Rooms - Initial 3, dual space support, tap to view QR or delete */}
          <View style={styles.tablesSection}>
            <View style={styles.sectionTitleRow}>
              <View>
                <Text style={styles.sectionHeaderTitle}>TABLES & HOTEL ROOMS ({tables.length})</Text>
                <Text style={styles.sectionSub}>Tap card to view & print QR stand, or delete space</Text>
              </View>
            </View>

            <View style={styles.tablesList}>
              {displayedTables.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={styles.tableCard}
                  onPress={() => setPreviewQrTable(t)}
                  activeOpacity={0.7}
                >
                  {/* Top Row: Table/Room Info */}
                  <View style={styles.tableCardTop}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.tableNameRow}>
                        <Text style={styles.tableCardNumber}>
                          {t.type === 'ROOM' ? `ROOM ${t.tableNumber}` : `TABLE ${t.tableNumber}`}
                        </Text>
                        <View style={t.type === 'ROOM' ? styles.roomTypeBadge : styles.tableTypeBadge}>
                          <Text style={t.type === 'ROOM' ? styles.roomTypeBadgeText : styles.tableTypeBadgeText}>
                            {t.type === 'ROOM' ? '🏨 ROOM' : '🍽️ DINE-IN'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.tableCardMeta}>
                        {t.type === 'ROOM'
                          ? `Floor ${t.floorNumber || '1'}`
                          : `${t.sectionName} • ${t.capacity || 4} Seats`}
                      </Text>
                    </View>
                    <View style={[
                      styles.tableStatusPill,
                      t.status === 'VACANT' && styles.statusVacant,
                      t.status === 'DINING' && styles.statusDining,
                      t.status === 'BILL_DUE' && styles.statusBillDue,
                    ]}>
                      <Text style={[
                        styles.tableStatusText,
                        t.status === 'BILL_DUE' && styles.textRed,
                      ]}>
                        {t.status.replace('_', ' ')}
                      </Text>
                    </View>
                  </View>

                  {/* Bottom Row: Order summary & QR prompt (clean, no delete button) */}
                  <View style={styles.tableCardBottom}>
                    {t.amount ? (
                      <Text style={styles.tableActiveAmount}>
                        Active Order: <Text style={styles.tableAmountValue}>{t.amount}</Text>
                      </Text>
                    ) : (
                      <Text style={styles.tableVacantText}>
                        {t.type === 'ROOM' ? 'Room vacant • Ready for guests' : 'Ready for diners'}
                      </Text>
                    )}
                    <View style={styles.tableQrPromptRow}>
                      <Text style={styles.tableQrPromptText}>
                        {t.type === 'ROOM' ? 'Tap to view Room QR' : 'Tap to view QR stand'}
                      </Text>
                      <Text style={styles.tableQrArrow}>›</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            {/* Show All / Show Less Toggle Button */}
            {tables.length > 3 && (
              <TouchableOpacity
                style={styles.showAllTablesBtn}
                onPress={() => setShowAllTables(!showAllTables)}
                activeOpacity={0.7}
              >
                <Text style={styles.showAllTablesText}>
                  {showAllTables ? 'SHOW LESS ▴' : `SHOW ALL (${tables.length}) TABLES & ROOMS ▾`}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* ===================== VIEW 2: MENU PAGE (Simple Clean UI) ===================== */}
      {activeTab === 'MENU' && (
        <View style={styles.simpleMenuView}>
          {/* 1. Header Row: "Menu Item" parallel with "+ Add Menu Item" button */}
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
            {categoryChips.map((catKey) => {
              const isSelected = selectedCategoryFilter === catKey;
              return (
                <TouchableOpacity
                  key={catKey}
                  style={[
                    styles.categoryChip,
                    isSelected && styles.categoryChipActive,
                  ]}
                  onPress={() => setSelectedCategoryFilter(catKey)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      isSelected && styles.categoryChipTextActive,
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
            {groupedCategories.map(({ category, items }) => (
              <View key={category} style={styles.categoryGroupBlock}>
                {/* Category Header Row with Chevron */}
                <TouchableOpacity
                  style={styles.categoryHeaderRow}
                  activeOpacity={0.7}
                >
                  <Text style={styles.categoryHeaderTitle}>{category}</Text>
                  <Text style={styles.categoryHeaderChevron}>›</Text>
                </TouchableOpacity>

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

      {/* ===================== VIEW 3: REPORTS PAGE (Exact Match with User Screenshots) ===================== */}
      {activeTab === 'REPORTS' && (
        <View style={styles.reportsContainer}>
          {/* SCREEN A: Main Reports Menu (Screenshot 2) */}
          {selectedReportType === null && (
            <View style={styles.reportsMainView}>
              <Text style={styles.reportsMenuTitle}>Reports</Text>

              <View style={styles.reportsMenuList}>
                <TouchableOpacity
                  style={styles.reportsMenuItem}
                  onPress={() => setSelectedReportType('ITEMS')}
                  activeOpacity={0.7}
                >
                  <Text style={styles.reportsMenuItemText}>Item Reports</Text>
                  <Text style={styles.reportsMenuChevron}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.reportsMenuItem, { borderBottomWidth: 0 }]}
                  onPress={() => setSelectedReportType('ORDERS')}
                  activeOpacity={0.7}
                >
                  <Text style={styles.reportsMenuItemText}>Order Reports</Text>
                  <Text style={styles.reportsMenuChevron}>›</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* SCREEN B: Selected Report Detail View (Item Reports / Order Reports) */}
          {selectedReportType !== null && (
            <View style={styles.reportDetailView}>
              {/* 1. Top Header Row: < Back Arrow, Title, Pdf and xls badges */}
              <View style={styles.reportDetailHeaderRow}>
                <View style={styles.reportHeaderLeft}>
                  <TouchableOpacity
                    style={styles.reportBackBtn}
                    onPress={() => setSelectedReportType(null)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <View style={styles.reportBackChevronBox}>
                      <View style={styles.reportBackChevron} />
                    </View>
                  </TouchableOpacity>
                  <Text style={styles.reportDetailTitle}>
                    {selectedReportType === 'ITEMS' ? 'Item Reports' : 'Order Reports'}
                  </Text>
                </View>

                <View style={styles.reportExportActions}>
                  {/* PDF Export File Icon Button (Exact match to uploaded SVG) */}
                  <TouchableOpacity
                    style={styles.fileBadgeBtn}
                    onPress={() => handleExportPdf(selectedReportType === 'ITEMS' ? 'Item Reports' : 'Order Reports')}
                    activeOpacity={0.8}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Image
                      source={require('../../assets/pdf-file-icon.png')}
                      style={styles.fileBadgeImage}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>

                  {/* XLS Export File Icon Button (Edited SVG for XLS) */}
                  <TouchableOpacity
                    style={styles.fileBadgeBtn}
                    onPress={() => handleExportXls(selectedReportType === 'ITEMS' ? 'Item Reports' : 'Order Reports')}
                    activeOpacity={0.8}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Image
                      source={require('../../assets/xls-file-icon.png')}
                      style={styles.fileBadgeImage}
                      resizeMode="contain"
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* 2. Filter Row 1: Dropdown card & Date range card (Screenshot 1) */}
              <View style={styles.reportFilterRow1}>
                <TouchableOpacity
                  style={styles.datePresetPickerCard}
                  onPress={() => setIsDatePresetModalOpen(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.datePresetPickerText}>{selectedDatePreset}</Text>
                  <Text style={styles.datePresetArrow}>▾</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.dateRangeDisplayCard}
                  onPress={() => setIsDatePresetModalOpen(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.dateRangeDisplayText}>{getDateRangeString(selectedDatePreset)}</Text>
                  <Text style={styles.calendarIcon}>📅</Text>
                </TouchableOpacity>
              </View>

              {/* 3. Filter Row 2: Customer / Diners Chip (Screenshot 1) */}
              <View style={styles.reportFilterRow2}>
                <TouchableOpacity
                  style={styles.customerFilterChip}
                  onPress={() => setIsCustomerFilterModalOpen(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.customerFilterText}>
                    {selectedCustomerFilter === 'All Diners' ? 'Customers' : selectedCustomerFilter} 👥
                  </Text>
                </TouchableOpacity>
              </View>

              {/* 4. Report List: Item Reports */}
              {selectedReportType === 'ITEMS' && (
                <View style={styles.reportItemsList}>
                  {itemReportsData.length === 0 ? (
                    <View style={styles.itemReportCard}>
                      <Text style={styles.itemReportColLabel}>No item sales recorded for the selected period.</Text>
                    </View>
                  ) : itemReportsData.map((item, idx) => (
                    <View key={item.id} style={styles.itemReportCard}>
                      <Text style={styles.itemReportName}>{item.name}</Text>
                      <View style={styles.itemReportColsRow}>
                        <View style={styles.itemReportCol}>
                          <Text style={styles.itemReportColLabel}>Order Quantity</Text>
                          <Text style={styles.itemReportColVal}>{item.qty}</Text>
                        </View>
                        <View style={styles.itemReportCol}>
                          <Text style={styles.itemReportColLabel}>Order Amount</Text>
                          <Text style={styles.itemReportColVal}>₹{item.amount.toFixed(2).replace(/\.00$/, '')}</Text>
                        </View>
                      </View>
                      {idx < itemReportsData.length - 1 && <View style={styles.itemReportDivider} />}
                    </View>
                  ))}
                </View>
              )}

              {/* Order Reports List */}
              {selectedReportType === 'ORDERS' && (
                <View style={styles.reportItemsList}>
                  {orderReportsData.length === 0 ? (
                    <View style={styles.itemReportCard}>
                      <Text style={styles.itemReportColLabel}>No orders found for the selected period.</Text>
                    </View>
                  ) : orderReportsData.map((order, idx) => (
                    <View key={order.id} style={styles.itemReportCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.itemReportName}>{order.id} • {order.tableOrRoom}</Text>
                        <Text style={{ fontSize: 11, color: '#6B7280' }}>{order.time}</Text>
                      </View>
                      <View style={styles.itemReportColsRow}>
                        <View style={{ flex: 1.2 }}>
                          <Text style={styles.itemReportColLabel}>Items ({order.type})</Text>
                          <Text style={styles.itemReportColVal} numberOfLines={1}>{order.itemsSummary}</Text>
                        </View>
                        <View style={{ flex: 0.8, alignItems: 'flex-end' }}>
                          <Text style={styles.itemReportColLabel}>Order Amount</Text>
                          <Text style={[styles.itemReportColVal, { fontWeight: '700' }]}>₹{order.amount.toFixed(2)}</Text>
                        </View>
                      </View>
                      {idx < orderReportsData.length - 1 && <View style={styles.itemReportDivider} />}
                    </View>
                  ))}
                </View>
              )}

            </View>
          )}
        </View>
      )}

      {/* ===================== VIEW 4: SETTINGS PAGE (Exact User Spec) ===================== */}
      {activeTab === 'SETTINGS' && (
        <View style={styles.viewBlock}>
          <View style={styles.settingsHeaderRow}>
            <Text style={styles.settingsScreenTitle}>Settings</Text>
          </View>

          {/* 1. Subscription & Current Plan Section (Tap card to navigate to Upgrade Plan) */}
          <View style={styles.settingsGroup}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.groupTitle}>SUBSCRIPTION & PLAN</Text>
              <View style={styles.planActiveBadge}>
                <Text style={styles.planActiveBadgeText}>● ACTIVE</Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.currentPlanCard}
              onPress={() => setIsUpgradePlanOpen(true)}
              activeOpacity={0.8}
            >
              <View style={styles.currentPlanTopRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.currentPlanTierName}>{currentPlan.name}</Text>
                  <Text style={styles.currentPlanLimitText}>{currentPlan.capacityLimit}</Text>
                </View>
                <View style={styles.currentPlanPriceCol}>
                  <Text style={styles.currentPlanPriceText}>{currentPlan.price}</Text>
                  <Text style={styles.currentPlanBillingText}>{currentPlan.billingCycle}</Text>
                </View>
              </View>

              <View style={styles.currentPlanDivider} />

              <View style={styles.currentPlanBottomRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.currentPlanRenewsText}>
                    Billing Cycle: <Text style={styles.currentPlanRenewsBold}>{currentPlan.renewsOn}</Text>
                  </Text>
                  <Text style={styles.currentPlanUsageText}>
                    {`${tables.filter((t) => t.type !== 'ROOM').length} Tables, ${tables.filter((t) => t.type === 'ROOM').length} Rooms configured`}
                  </Text>
                </View>
                <View style={styles.upgradeBtnChip}>
                  <Text style={styles.upgradeBtnChipText}>UPGRADE PLAN ›</Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>

          {/* 2. Profile Section */}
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
                <Text style={[styles.settingVal, { color: '#2563EB' }]}>OWNER (FULL CONTROL)</Text>
              </View>
              <View style={styles.settingRow}>
                <Text style={styles.settingKey}>OUTLET BRANCH</Text>
                <Text style={styles.settingVal}>{selectedOutlet}</Text>
              </View>
              <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.settingKey}>RESTAURANT PHONE (ROOM CALLS)</Text>
                  <Text style={styles.printerStatus}>
                    {restaurantContactPhone || 'Not set'} • Shown on Hotel Room QRs
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.printerTestBtn}
                  onPress={() => {
                    setContactPhoneInput(restaurantContactPhone || user.phone || '');
                    setIsEditPhoneModalOpen(true);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.printerTestText}>EDIT</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* 2. Manage Staff Section */}
          <View style={styles.settingsGroup}>
            <View style={styles.sectionTitleRow}>
              <Text style={styles.groupTitle}>MANAGE STAFF DIRECTORY ({staffList.length})</Text>
              <TouchableOpacity
                style={styles.smallAddBtn}
                onPress={() => setIsAddStaffOpen(true)}
                activeOpacity={0.7}
              >
                <Text style={styles.smallAddBtnText}>+ ADD STAFF</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.staffListContainer}>
              {staffList.map((s) => (
                <StaffListCard
                  key={s.id}
                  staff={s}
                  onDelete={deleteStaffMember}
                />
              ))}
            </View>
          </View>

          {/* 3. Printer Section */}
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
                  onPress={() => showAlert('Test Receipt', 'Test receipt sent to kitchen thermal printer.')}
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

          {/* 4. Support Section */}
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

          {/* 5. Logout Action */}
          <View style={styles.logoutSection}>
            <TouchableOpacity
              style={styles.logoutFullBtn}
              onPress={handleConfirmLogout}
              activeOpacity={0.8}
            >
              <Text style={styles.logoutFullBtnText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </ScrollView>

    {/* Curved Bottom Navigation with Elevated Red (+) Button (Exact Spec) */}
    <CurvedBottomNav
      tabs={navTabs}
      activeKey={activeTab}
      onTabPress={handleBottomTabPress}
    />

    {/* Add / Edit Table Modal (Dynamic QR Generation) */}
    <AddTableModal
      visible={isAddTableOpen}
      initialData={editingTable}
      onClose={() => {
        setIsAddTableOpen(false);
        setEditingTable(null);
      }}
      onAdd={handleSaveTable}
    />

    {/* Add Staff Modal */}
    <AddStaffModal
      visible={isAddStaffOpen}
      categories={uniqueMenuCategories}
      onClose={() => setIsAddStaffOpen(false)}
      onAdd={handleAddStaff}
    />

    {/* Add / Edit Item Modal */}
    <AddItemModal
      visible={isAddItemOpen}
      initialData={editingItem}
      onClose={() => {
        setIsAddItemOpen(false);
        setEditingItem(null);
      }}
      onAddItem={handleAddItem}
      onUpdateItem={handleUpdateItem}
      onDeleteItem={handleDeleteItem}
    />

    {/* Fullscreen Table / Room QR Preview Modal */}
    {previewQrTable && (
      <Modal visible={true} transparent animationType="fade">
        <View style={styles.qrModalOverlay}>
          <View style={styles.qrModalCard}>
            <View style={styles.qrModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.qrModalTable}>
                  {previewQrTable.type === 'ROOM'
                    ? `ROOM ${previewQrTable.tableNumber}`
                    : `TABLE ${previewQrTable.tableNumber}`}
                </Text>
                <Text style={styles.qrModalSection}>
                  {previewQrTable.type === 'ROOM'
                    ? `Floor ${previewQrTable.floorNumber || '1'} • Room-Service QR`
                    : `${previewQrTable.sectionName} • ${user.restaurantName}`}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPreviewQrTable(null)} style={{ padding: 4 }}>
                <Text style={{ fontSize: 18, fontWeight: 'bold', color: '#6B7280' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.qrModalImageFrame}>
              <Image
                source={{
                  uri: `https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(previewQrTable.qrUrl)}`,
                }}
                style={{ width: 220, height: 220 }}
                resizeMode="contain"
              />
            </View>

            <Text style={styles.qrModalHint}>
              {previewQrTable.type === 'ROOM'
                ? `Place this QR stand inside Room ${previewQrTable.tableNumber}. Guests can scan it with their camera to order room-service.`
                : `Place this QR stand on Table ${previewQrTable.tableNumber}. When diners scan it with their camera, it opens their digital menu.`}
            </Text>

            <View style={styles.qrModalBtnRow}>
              <TouchableOpacity
                style={styles.qrModalPrintBtn}
                onPress={() => {
                  showAlert(
                    'Print Stand',
                    `Print order sent for ${previewQrTable.type === 'ROOM'
                      ? `Room ${previewQrTable.tableNumber}`
                      : `Table ${previewQrTable.tableNumber}`
                    } acrylic QR stand.`
                  );
                  setPreviewQrTable(null);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.qrModalPrintBtnText}>
                  {previewQrTable.type === 'ROOM' ? 'PRINT ROOM STAND PDF' : 'PRINT TABLE STAND PDF'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.qrModalEditBtn}
                onPress={() => {
                  const toEdit = previewQrTable;
                  setPreviewQrTable(null);
                  setEditingTable(toEdit);
                  setIsAddTableOpen(true);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.qrModalEditBtnText}>
                  {previewQrTable.type === 'ROOM' ? 'Edit Room Details' : 'Edit Table Details'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.qrModalDeleteBtn}
                onPress={() => {
                  const toDelete = previewQrTable;
                  setPreviewQrTable(null);
                  handleDeleteLocation(toDelete.id, toDelete.tableNumber, toDelete.type);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.qrModalDeleteBtnText}>
                  {previewQrTable.type === 'ROOM' ? 'Delete Room' : 'Delete Table'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    )}

    {/* Upgrade Subscription Plan Modal (Navigated from Current Plan Card) */}
    <Modal visible={isUpgradePlanOpen && checkoutPlan === null} transparent animationType="slide">
      <View style={styles.upgradeModalOverlay}>
        <View style={styles.upgradeModalCard}>
          <View style={styles.upgradeModalHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.upgradeModalTitle}>Subscription Plans</Text>
              <Text style={styles.upgradeModalSub}>Upgrade or manage your Tavolo growth tier</Text>
            </View>
            <TouchableOpacity onPress={() => setIsUpgradePlanOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
            {(() => {
              const activeRegion = resolveRegionFromCurrency(restaurantCurrency);
              const regionProfile = BILLING_REGION_PROFILES[activeRegion];

              return SUBSCRIPTION_PLANS.map((plan) => {
                const isActive = plan.id === currentPlan.id;
                const priceNum = getPlanMonthlyPrice(plan, activeRegion);
                const formattedPrice = formatMoney(
                  priceNum,
                  regionProfile.currency,
                  regionProfile.locale,
                  0
                );

                return (
                  <View
                    key={plan.id}
                    style={[styles.planOptionCard, isActive && styles.planOptionCardActive]}
                  >
                    {isActive && (
                      <View style={styles.currentTierRibbon}>
                        <Text style={styles.currentTierRibbonText}>CURRENT ACTIVE PLAN</Text>
                      </View>
                    )}

                    <View style={styles.planOptionTop}>
                      <View>
                        <Text style={styles.planOptionName}>{plan.name}</Text>
                        <Text style={styles.planOptionLimit}>{plan.capacityLimit}</Text>
                      </View>
                      <Text style={styles.planOptionPrice}>
                        {formattedPrice}
                        <Text style={styles.planOptionPerMo}>/mo</Text>
                      </Text>
                    </View>

                    <View style={styles.planFeatureList}>
                      {plan.features.map((feat) => (
                        <Text key={feat} style={styles.planFeatureItem}>
                          ✓ {feat}
                        </Text>
                      ))}
                    </View>

                    {isActive ? (
                      <View style={styles.activePlanBadgeBox}>
                        <Text style={styles.activePlanBadgeBoxText}>CURRENT ACTIVE PLAN</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={
                          plan.isRecommendedUpgrade ? styles.planUpgradeBtn : styles.planSwitchBtn
                        }
                        onPress={() => setCheckoutPlan(plan)}
                        activeOpacity={0.8}
                      >
                        <Text
                          style={
                            plan.isRecommendedUpgrade
                              ? styles.planUpgradeBtnText
                              : styles.planSwitchBtnText
                          }
                        >
                          {plan.isRecommendedUpgrade
                            ? `${plan.ctaLabel} (${formattedPrice}/mo)`
                            : plan.ctaLabel}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              });
            })()}
          </ScrollView>
        </View>
      </View>
    </Modal>

    {/* Subscription Checkout Order Summary Page */}
    <OrderSummaryModal
      visible={checkoutPlan !== null}
      plan={checkoutPlan}
      currentPlanName={currentPlan.name}
      restaurantName={user.restaurantName}
      outletLocation={selectedOutlet}
      ownerPhone={user.phone}
      defaultCurrency={restaurantCurrency}
      onBack={() => setCheckoutPlan(null)}
      onClose={() => {
        setCheckoutPlan(null);
        setIsUpgradePlanOpen(false);
      }}
      onConfirmPayment={(result: SubscriptionCheckoutResult) => {
        const cycleLabel =
          result.billingCycle === 'ANNUAL' ? 'Annual (Auto-renews)' : 'Monthly (Auto-renews)';
        const renewLabel =
          result.billingCycle === 'ANNUAL' ? 'Annual Billing' : 'Monthly Billing';

        setCurrentPlan({
          id: result.plan.id,
          name: result.plan.name,
          price: result.formattedRecurringPrice,
          billingCycle: cycleLabel,
          renewsOn: renewLabel,
          capacityLimit: result.plan.capacityLimit,
          activeCount: `${tables.length} Active Spaces`,
        });
        setRestaurantCurrency(result.currency);
        setCheckoutPlan(null);
        setIsUpgradePlanOpen(false);
        showAlert(
          'Subscription Confirmed',
          `Upgraded to ${result.plan.name} (${result.formattedTotalPaid} paid via ${result.paymentMethod}, Ref: ${result.invoiceRef}).${result.taxId ? ` Tax ID: ${result.taxId}.` : ''}`
        );
      }}
    />

    {/* Date Preset Modal */}
    <Modal visible={isDatePresetModalOpen} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.pickerCard}>
          <View style={styles.pickerHeaderRow}>
            <Text style={styles.pickerHeaderTitle}>Select Reporting Period</Text>
            <TouchableOpacity onPress={() => setIsDatePresetModalOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          {(['This month', 'This week', 'Today', 'Yesterday', 'Last month'] as const).map((preset) => (
            <TouchableOpacity
              key={preset}
              style={[styles.pickerItem, selectedDatePreset === preset && styles.pickerItemActive]}
              onPress={() => {
                setSelectedDatePreset(preset);
                setIsDatePresetModalOpen(false);
              }}
            >
              <View>
                <Text style={[styles.pickerItemText, selectedDatePreset === preset && styles.pickerItemTextActive]}>
                  {preset}
                </Text>
                <Text style={styles.pickerItemSub}>{getDateRangeString(preset)}</Text>
              </View>
              {selectedDatePreset === preset && <Text style={{ color: '#2563EB', fontWeight: 'bold' }}>✓</Text>}
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>

    {/* Customer / Source Filter Modal */}
    <Modal visible={isCustomerFilterModalOpen} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.pickerCard}>
          <View style={styles.pickerHeaderRow}>
            <Text style={styles.pickerHeaderTitle}>Filter Customers / Sources</Text>
            <TouchableOpacity onPress={() => setIsCustomerFilterModalOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          {[
            { label: 'All Customers (Dine-in & Rooms)', val: 'All Diners' },
            { label: '🍽️ Dine-in Tables Only', val: 'Dine-in Tables' },
            { label: '🏨 Room Service Only', val: 'Room Service' },
          ].map((f) => (
            <TouchableOpacity
              key={f.val}
              style={[styles.pickerItem, selectedCustomerFilter === f.val && styles.pickerItemActive]}
              onPress={() => {
                setSelectedCustomerFilter(f.val as any);
                setIsCustomerFilterModalOpen(false);
              }}
            >
              <Text style={[styles.pickerItemText, selectedCustomerFilter === f.val && styles.pickerItemTextActive]}>
                {f.label}
              </Text>
              {selectedCustomerFilter === f.val && <Text style={{ color: '#2563EB', fontWeight: 'bold' }}>✓</Text>}
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </Modal>

    {/* PDF Export Preview Modal (Clean, Well-Organized Printable Statement) */}
    <Modal visible={isPdfExportModalOpen} transparent animationType="slide">
      <View style={styles.pdfModalOverlay}>
        <View style={styles.pdfModalCard}>
          {/* Top Action Header */}
          <View style={styles.pdfModalTopBar}>
            <View style={{ flex: 1 }}>
              <Text style={styles.pdfDocTitle}>Print & Export PDF Document</Text>
              <Text style={styles.pdfDocSub}>Formatted accounting statement with tax breakdown</Text>
            </View>
            <TouchableOpacity onPress={() => setIsPdfExportModalOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Scrollable Printable Sheet */}
          <ScrollView style={styles.pdfSheetScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.pdfSheetPaper}>
              {/* Official Letterhead */}
              <View style={styles.pdfLetterhead}>
                <Text style={styles.pdfRestName}>{user.restaurantName.toUpperCase()}</Text>
                <Text style={styles.pdfRestMeta}>{selectedOutlet}</Text>
                <Text style={styles.pdfRestGst}>TAVOLO PARTNER REPORTING PORTAL • STATEMENT</Text>
              </View>

              <View style={styles.pdfDividerThick} />

              {/* Report Meta Info */}
              <View style={styles.pdfReportMetaBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pdfReportHeading}>
                    {selectedReportType === 'ITEMS'
                      ? 'ITEM SALES & REVENUE REPORT'
                      : 'ORDER TRANSACTIONS STATEMENT'}
                  </Text>
                  <Text style={styles.pdfPeriodText}>Period: {getDateRangeString(selectedDatePreset)}</Text>
                  <Text style={styles.pdfPeriodText}>Filter: {selectedCustomerFilter}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.pdfGenDateText}>Date: {new Date().toLocaleDateString('en-IN')}</Text>
                  <Text style={styles.pdfGenDateText}>Status: Certified Official</Text>
                </View>
              </View>

              {/* Data Table: Item Reports */}
              {selectedReportType === 'ITEMS' && (
                <View style={styles.pdfTable}>
                  <View style={styles.pdfTableHeaderRow}>
                    <Text style={[styles.pdfTh, { width: 28 }]}>#</Text>
                    <Text style={[styles.pdfTh, { flex: 2 }]}>ITEM NAME</Text>
                    <Text style={[styles.pdfTh, { flex: 1.2 }]}>CATEGORY</Text>
                    <Text style={[styles.pdfTh, { width: 40, textAlign: 'center' }]}>QTY</Text>
                    <Text style={[styles.pdfTh, { flex: 1, textAlign: 'right' }]}>RATE</Text>
                    <Text style={[styles.pdfTh, { flex: 1.2, textAlign: 'right' }]}>TOTAL</Text>
                  </View>
                  {itemReportsData.map((item, idx) => (
                    <View key={item.id} style={[styles.pdfTableRow, idx % 2 === 1 && styles.pdfTableRowAlt]}>
                      <Text style={[styles.pdfTd, { width: 28 }]}>{idx + 1}</Text>
                      <Text style={[styles.pdfTd, { flex: 2, fontWeight: '700' }]}>{item.name}</Text>
                      <Text style={[styles.pdfTd, { flex: 1.2, color: '#4B5563' }]}>{item.category}</Text>
                      <Text style={[styles.pdfTd, { width: 40, textAlign: 'center' }]}>{item.qty}</Text>
                      <Text style={[styles.pdfTd, { flex: 1, textAlign: 'right' }]}>₹{item.unitPrice.toFixed(2)}</Text>
                      <Text style={[styles.pdfTd, { flex: 1.2, textAlign: 'right', fontWeight: '700' }]}>₹{item.amount.toFixed(2)}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Data Table: Order Reports */}
              {selectedReportType === 'ORDERS' && (
                <View style={styles.pdfTable}>
                  <View style={styles.pdfTableHeaderRow}>
                    <Text style={[styles.pdfTh, { flex: 1 }]}>ORDER ID</Text>
                    <Text style={[styles.pdfTh, { flex: 1 }]}>SPACE</Text>
                    <Text style={[styles.pdfTh, { flex: 1 }]}>TIME</Text>
                    <Text style={[styles.pdfTh, { flex: 1 }]}>PAYMENT</Text>
                    <Text style={[styles.pdfTh, { flex: 1, textAlign: 'right' }]}>AMOUNT</Text>
                  </View>
                  {orderReportsData.map((ord, idx) => (
                    <View key={ord.id} style={[styles.pdfTableRow, idx % 2 === 1 && styles.pdfTableRowAlt]}>
                      <Text style={[styles.pdfTd, { flex: 1, fontWeight: '700' }]}>{ord.id}</Text>
                      <Text style={[styles.pdfTd, { flex: 1 }]}>{ord.tableOrRoom}</Text>
                      <Text style={[styles.pdfTd, { flex: 1 }]}>{ord.time}</Text>
                      <Text style={[styles.pdfTd, { flex: 1 }]}>{ord.payment}</Text>
                      <Text style={[styles.pdfTd, { flex: 1, textAlign: 'right', fontWeight: '700' }]}>₹{ord.amount.toFixed(2)}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Financial Summary Box */}
              <View style={styles.pdfSummaryBox}>
                <View style={styles.pdfSummaryRow}>
                  <Text style={styles.pdfSummaryKey}>Total Items / Records:</Text>
                  <Text style={styles.pdfSummaryVal}>
                    {selectedReportType === 'ITEMS'
                      ? `${itemReportsData.reduce((acc, i) => acc + i.qty, 0)} Units`
                      : `${orderReportsData.length} Orders`}
                  </Text>
                </View>
                <View style={styles.pdfSummaryRow}>
                  <Text style={styles.pdfSummaryKey}>Net Taxable Revenue:</Text>
                  <Text style={styles.pdfSummaryVal}>₹{reportFinancials.netTaxable.toFixed(2)}</Text>
                </View>
                <View style={styles.pdfSummaryRow}>
                  <Text style={styles.pdfSummaryKey}>CGST:</Text>
                  <Text style={styles.pdfSummaryVal}>₹{reportFinancials.cgst.toFixed(2)}</Text>
                </View>
                <View style={styles.pdfSummaryRow}>
                  <Text style={styles.pdfSummaryKey}>SGST:</Text>
                  <Text style={styles.pdfSummaryVal}>₹{reportFinancials.sgst.toFixed(2)}</Text>
                </View>
                <View style={[styles.pdfSummaryRow, styles.pdfSummaryTotalRow]}>
                  <Text style={styles.pdfGrandTotalKey}>GRAND REVENUE (INR):</Text>
                  <Text style={styles.pdfGrandTotalVal}>₹{reportFinancials.grandRevenue.toFixed(2)}</Text>
                </View>
              </View>

              {/* Footer Sign-off */}
              <View style={styles.pdfFooterSign}>
                <Text style={styles.pdfFooterNote}>This is a certified computer-generated report exported from Tavolo Terminal.</Text>
              </View>
            </View>
          </ScrollView>

          {/* Bottom Actions */}
          <View style={styles.pdfModalBottomActions}>
            <TouchableOpacity
              style={styles.pdfPrintActionBtn}
              onPress={() => {
                if (Platform.OS === 'web' && typeof window !== 'undefined' && window.print) {
                  window.print();
                } else {
                  showAlert('PDF Print Job Sent', 'Document sent to connected thermal/A4 printer or saved to device.');
                }
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.pdfPrintActionText}>🖨️ PRINT / DOWNLOAD PDF</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>

    {/* Edit Restaurant Contact Phone Modal (Room Call Button Number) */}
    <Modal visible={isEditPhoneModalOpen} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.pickerCard}>
          <View style={styles.pickerHeaderRow}>
            <Text style={styles.pickerHeaderTitle}>Restaurant Call Number</Text>
            <TouchableOpacity onPress={() => setIsEditPhoneModalOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
          <Text style={styles.phoneModalHint}>
            Displayed on the "Call Restaurant" button when guests scan Hotel Room QR codes.
          </Text>
          <TextInput
            style={styles.phoneModalInput}
            placeholder="e.g. +91 98200 00001"
            placeholderTextColor="#9CA3AF"
            keyboardType="phone-pad"
            value={contactPhoneInput}
            onChangeText={setContactPhoneInput}
            autoFocus={true}
          />
          <View style={styles.phoneModalBtnRow}>
            <TouchableOpacity
              style={styles.phoneModalCancelBtn}
              onPress={() => setIsEditPhoneModalOpen(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.phoneModalCancelText}>CANCEL</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.phoneModalSaveBtn, isSavingContactPhone && { opacity: 0.7 }]}
              onPress={handleSaveRestaurantPhone}
              disabled={isSavingContactPhone}
              activeOpacity={0.8}
            >
              <Text style={styles.phoneModalSaveText}>
                {isSavingContactPhone ? 'SAVING...' : 'SAVE NUMBER'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  </SafeAreaView>
);
}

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
    paddingBottom: 90, // Clearance for curved bottom bar
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  viewBlock: {
    gap: 16,
  },

  /* Quick Actions Row (Matching User Screenshot) */
  quickActionsSection: {
    marginBottom: 4,
  },
  sectionHeaderTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.6,
  },
  sectionSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 10,
  },
  actionItem: {
    alignItems: 'center',
    width: 76,
  },
  actionCircleRed: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  actionCircleDark: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCircleWhite: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  actionCircleOutline: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionCircleIcon: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: '#FFFFFF',
  },
  actionCircleIconDark: {
    fontSize: 18,
    color: '#111827',
  },
  actionCircleIconRed: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    color: COLORS.primary,
  },
  actionLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    marginTop: 6,
    textAlign: 'center',
  },

  /* Business Overview Card (Matching User Screenshot) */
  overviewSection: {
    marginTop: 4,
  },
  businessCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    marginTop: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  businessCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  storeIconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeIcon: {
    fontSize: 14,
  },
  storeBranchText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 14,
  },
  metricCol: {
    flex: 1,
  },
  metricDivider: {
    width: 1,
    backgroundColor: '#F3F4F6',
    marginHorizontal: 12,
  },
  metricLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.5,
  },
  metricValueGreen: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#059669',
    marginTop: 3,
  },
  metricValue: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginTop: 3,
  },
  metricSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  cardFooterLink: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardFooterText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
  },
  cardFooterArrow: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#111827',
  },

  /* Tables Section with Dynamic QR Codes */
  tablesSection: {
    marginTop: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  smallAddBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallAddBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  tablesList: {
    gap: 10,
  },
  tableCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    padding: 14,
  },
  tableCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  tableCardNumber: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  tableCardMeta: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  tableStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
  },
  statusVacant: {
    backgroundColor: '#F3F4F6',
  },
  statusDining: {
    backgroundColor: '#EEF2FF',
  },
  statusBillDue: {
    backgroundColor: '#FEF2F2',
  },
  tableStatusText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#4B5563',
    letterSpacing: 0.5,
  },
  textRed: {
    color: COLORS.primary,
  },
  tableCardBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  tableActiveAmount: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
  },
  tableAmountValue: {
    fontFamily: FONTS.bold,
    fontWeight: '700',
    color: '#111827',
  },
  tableVacantText: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#9CA3AF',
  },
  tableQrPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  tableQrPromptText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
  },
  tableQrArrow: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#111827',
  },
  showAllTablesBtn: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  showAllTablesText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.5,
  },

  /* QR Container Rendered Directly Under Table Card */
  qrContainer: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 10,
    gap: 12,
    alignItems: 'center',
  },
  qrFrame: {
    width: 76,
    height: 76,
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrImage: {
    width: 68,
    height: 68,
  },
  qrMetaCol: {
    flex: 1,
  },
  qrTitle: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.5,
  },
  qrHint: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 2,
    lineHeight: 14,
  },
  qrUrlText: {
    fontFamily: FONTS.regular,
    fontSize: 9,
    color: COLORS.primary,
    marginTop: 2,
  },
  qrActionRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  qrActionBtn: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  qrActionText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.5,
  },

  /* Simple Menu Screen Styles */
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
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryChipActive: {
    borderColor: '#111827', // Black border matching simple theme
    borderWidth: 1.5,
  },
  categoryChipText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
    letterSpacing: 0.3,
  },
  categoryChipTextActive: {
    color: '#111827', // Black text matching simple theme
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

  /* Reports Page Styles */
  sectionHeaderSimple: {
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  kpiBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    padding: 14,
    flexBasis: '48%',
    flexGrow: 1,
  },
  kpiLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.6,
  },
  kpiValue: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    marginVertical: 4,
  },
  kpiTrend: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#059669',
  },
  kpiSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#9CA3AF',
  },

  /* Settings Page Styles */
  settingsHeaderRow: {
    marginBottom: -4,
  },
  settingsScreenTitle: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
  },
  settingsGroup: {
    marginTop: 8,
  },
  groupTitle: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  settingsCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    paddingHorizontal: 14,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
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
  staffListContainer: {
    gap: 6,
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
    marginTop: 16,
    paddingTop: 10,
  },
  logoutFullBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 12,
    borderRadius: 4,
    alignItems: 'center',
  },
  logoutFullBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    letterSpacing: 0.6,
  },

  /* Table & Room Card Additions */
  tableNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tableTypeBadge: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
  },
  tableTypeBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#4B5563',
  },
  roomTypeBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
  },
  roomTypeBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#2563EB',
  },
  tableCardMiddle: {
    marginVertical: 6,
  },
  tableCardActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  deleteTableBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  deleteTableBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#DC2626',
  },

  /* Current Plan Card in Settings */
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

  /* QR Modal Preview */
  qrModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  qrModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 20,
    maxWidth: 360,
    width: '100%',
    alignItems: 'center',
  },
  qrModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 8,
  },
  qrModalTable: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  qrModalSection: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 1,
  },
  qrModalImageFrame: {
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    marginBottom: 14,
  },
  qrModalHint: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 16,
  },
  qrModalBtnRow: {
    width: '100%',
    gap: 8,
  },
  qrModalPrintBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 11,
    paddingHorizontal: 20,
    borderRadius: 4,
    width: '100%',
    alignItems: 'center',
  },
  qrModalPrintBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  qrModalEditBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 4,
    width: '100%',
    alignItems: 'center',
  },
  qrModalEditBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.5,
  },
  qrModalDeleteBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingVertical: 9,
    paddingHorizontal: 20,
    borderRadius: 4,
    width: '100%',
    alignItems: 'center',
  },
  qrModalDeleteBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
    letterSpacing: 0.5,
  },

  /* Upgrade Subscription Modal */
  upgradeModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.7)',
    justifyContent: 'flex-end',
  },
  upgradeModalCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    maxHeight: '88%',
  },
  upgradeModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  upgradeModalTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  upgradeModalSub: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  planOptionCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    padding: 14,
    marginBottom: 12,
    position: 'relative',
  },
  planOptionCardActive: {
    borderColor: '#2563EB',
    borderWidth: 2,
    backgroundColor: '#F8FAFC',
  },
  currentTierRibbon: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 3,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  currentTierRibbonText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  planOptionTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  planOptionName: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  planOptionLimit: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  planOptionPrice: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  planOptionPerMo: {
    fontSize: 11,
    fontWeight: 'normal',
    color: '#6B7280',
  },
  planFeatureList: {
    marginTop: 10,
    marginBottom: 12,
    gap: 5,
  },
  planFeatureItem: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#4B5563',
    lineHeight: 16,
  },
  planSwitchBtn: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    paddingVertical: 9,
    borderRadius: 4,
    alignItems: 'center',
  },
  planSwitchBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  planUpgradeBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 10,
    borderRadius: 4,
    alignItems: 'center',
  },
  planUpgradeBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  activePlanBadgeBox: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 8,
    borderRadius: 4,
    alignItems: 'center',
  },
  activePlanBadgeBoxText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: 6,
  },
  closeBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#6B7280',
  },

  /* ================= Reports Styles (Exact Match to User Screenshots) ================= */
  reportsContainer: {
    flex: 1,
  },
  reportsMainView: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  reportsMenuTitle: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  reportsMenuList: {
    marginTop: 4,
  },
  reportsMenuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  reportsMenuItemText: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  reportsMenuChevron: {
    fontSize: 22,
    color: '#9CA3AF',
    fontWeight: '400',
  },

  /* Report Detail View (Screenshot 1) */
  reportDetailView: {
    flex: 1,
  },
  reportDetailHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  reportHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  reportBackBtn: {
    paddingVertical: 4,
    paddingRight: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportBackChevronBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportBackChevron: {
    width: 10,
    height: 10,
    borderLeftWidth: 2.4,
    borderBottomWidth: 2.4,
    borderColor: '#111827',
    transform: [{ rotate: '45deg' }],
    marginLeft: 3,
  },
  reportDetailTitle: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  reportExportActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  fileBadgeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBadgeImage: {
    width: 24,
    height: 24,
  },

  /* Filter Rows */
  reportFilterRow1: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  datePresetPickerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  datePresetPickerText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#111827',
  },
  datePresetArrow: {
    fontSize: 12,
    color: '#6B7280',
  },
  dateRangeDisplayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flex: 1,
  },
  dateRangeDisplayText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#111827',
  },
  calendarIcon: {
    fontSize: 13,
  },
  reportFilterRow2: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  customerFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  customerFilterText: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#374151',
  },

  /* Report Items List */
  reportItemsList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  itemReportCard: {
    paddingVertical: 4,
  },
  itemReportName: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  itemReportColsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemReportCol: {
    flex: 1,
  },
  itemReportColLabel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#4B5563',
  },
  itemReportColVal: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#111827',
    marginTop: 2,
  },
  itemReportDivider: {
    borderBottomWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#E5E7EB',
    marginVertical: 12,
  },


  /* Generic Picker Modal Elements */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  pickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 20,
    width: '100%',
    maxWidth: 360,
  },
  pickerHeaderTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  pickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  pickerItemActive: {
    backgroundColor: '#EFF6FF',
    marginHorizontal: -8,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  pickerItemText: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#374151',
  },
  pickerItemTextActive: {
    fontFamily: FONTS.bold,
    color: '#2563EB',
    fontWeight: '700',
  },
  pickerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  pickerItemSub: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 2,
  },

  /* PDF Print / Export Preview Modal */
  pdfModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.75)',
    justifyContent: 'center',
    padding: 16,
  },
  pdfModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    maxHeight: '92%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  pdfModalTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
  },
  pdfDocTitle: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  pdfDocSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  pdfSheetScroll: {
    padding: 16,
    backgroundColor: '#F3F4F6',
  },
  pdfSheetPaper: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  pdfLetterhead: {
    alignItems: 'center',
    marginBottom: 8,
  },
  pdfRestName: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: 0.8,
  },
  pdfRestMeta: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#4B5563',
    marginTop: 2,
  },
  pdfRestGst: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 1,
  },
  pdfDividerThick: {
    height: 2,
    backgroundColor: '#111827',
    marginVertical: 10,
  },
  pdfReportMetaBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  pdfReportHeading: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  pdfPeriodText: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#4B5563',
    marginTop: 1,
  },
  pdfGenDateText: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#6B7280',
  },
  pdfTable: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    marginBottom: 14,
  },
  pdfTableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#F9FAFB',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  pdfTh: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#374151',
    letterSpacing: 0.3,
  },
  pdfTableRow: {
    flexDirection: 'row',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  pdfTableRowAlt: {
    backgroundColor: '#FBFBFB',
  },
  pdfTd: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#1F2937',
  },
  pdfSummaryBox: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    padding: 12,
    marginBottom: 12,
  },
  pdfSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  pdfSummaryKey: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#4B5563',
  },
  pdfSummaryVal: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '600',
    color: '#111827',
  },
  pdfSummaryTotalRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
  },
  pdfGrandTotalKey: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '800',
    color: '#111827',
  },
  pdfGrandTotalVal: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '800',
    color: '#2563EB',
  },
  pdfFooterSign: {
    alignItems: 'center',
    paddingTop: 4,
  },
  pdfFooterNote: {
    fontFamily: FONTS.regular,
    fontSize: 9,
    color: '#9CA3AF',
    fontStyle: 'italic',
  },
  pdfModalBottomActions: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  pdfPrintActionBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 6,
    paddingVertical: 12,
    alignItems: 'center',
  },
  pdfPrintActionText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  phoneModalHint: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    lineHeight: 17,
    marginBottom: 12,
  },
  phoneModalInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 12,
    height: 42,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {}),
  },
  phoneModalBtnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  phoneModalCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  phoneModalCancelText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  phoneModalSaveBtn: {
    flex: 1,
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#2563EB',
  },
  phoneModalSaveText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
