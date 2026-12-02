import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { AppHeader } from '../components/common/AppHeader';
import { CurvedBottomNav, NavTabItem } from '../components/common/CurvedBottomNav';
import { FONTS } from '../theme/typography';
import { COLORS } from '../theme/colors';
import { staffApi, getStaffSocket } from '../services/api';
import { WsClientEvents, WsServerEvents, OrderStatus } from '@tavolo/shared-types';
import { showAlert, confirmAction } from '../utils/platformAlert';

interface KitchenTicket {
  id: string;
  ticketNumber: string;
  tableNumber: string;
  elapsedTime: string;
  isUrgent: boolean;
  status: 'PENDING' | 'COOKING' | 'READY';
  orderType?: 'DINE_IN' | 'ROOM_SERVICE';
  serverName?: string;
  createdAt?: string;
  items: { name: string; qty: number; note?: string; station?: string }[];
}

const formatElapsedTime = (placedAtIso?: string): string => {
  if (!placedAtIso) return '00:00';
  const diffMs = Math.max(0, Date.now() - new Date(placedAtIso).getTime());
  const mins = Math.floor(diffMs / 60000);
  const secs = Math.floor((diffMs % 60000) / 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const mapOrderToTicket = (ord: any): KitchenTicket => {
  const placed = ord.placedAt || ord.createdAt;
  const diffMins = placed ? Math.floor((Date.now() - new Date(placed).getTime()) / 60000) : 0;
  const rawTableNum = ord.table?.tableNumber;
  const isRoom = ord.table?.type === 'ROOM';
  const tableLabel = rawTableNum
    ? isRoom
      ? rawTableNum.toLowerCase().startsWith('room')
        ? rawTableNum
        : `Room ${rawTableNum}`
      : rawTableNum.toLowerCase().startsWith('table')
        ? rawTableNum
        : `Table ${rawTableNum}`
    : 'Table';

  const rawStatus = String(ord.status || 'PLACED').toUpperCase();
  const mappedStatus: KitchenTicket['status'] =
    rawStatus === 'PREPARING'
      ? 'COOKING'
      : rawStatus === 'READY' || rawStatus === 'SERVED'
        ? 'READY'
        : 'PENDING';

  return {
    id: ord.id,
    ticketNumber: `KOT-${ord.orderNumber || String(ord.id).slice(-4).toUpperCase()}`,
    tableNumber: tableLabel,
    elapsedTime: formatElapsedTime(placed),
    isUrgent: diffMins >= 15,
    status: mappedStatus,
    orderType: isRoom ? 'ROOM_SERVICE' : 'DINE_IN',
    serverName: ord.serverName || (ord.sessionId ? 'QR Order' : 'POS Order'),
    createdAt: placed
      ? new Date(placed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '--:--',
    items: (ord.items || []).map((it: any) => ({
      name: it.itemNameSnapshot || it.menuItem?.name || it.name || 'Dish',
      qty: it.quantity ?? 1,
      note: it.specialNotes || undefined,
      station: it.menuItem?.category?.name || 'Main Kitchen',
    })),
  };
};

export default function KitchenScreen() {
  const { user, logout } = useAuth();
  const [activeNavTab, setActiveNavTab] = useState<'ORDERS' | 'HISTORY' | 'SETTINGS'>('ORDERS');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COOKING' | 'READY'>('ALL');
  const [stationFilter, setStationFilter] = useState<string>('ALL');
  const [soundAlerts, setSoundAlerts] = useState<boolean>(true);
  const [autoBumpUrgent, setAutoBumpUrgent] = useState<boolean>(false);

  // Active Kitchen Order Tickets (loaded live from API + Socket.IO)
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);

  // Completed KOT history for today (loaded live from API)
  const [historyTickets, setHistoryTickets] = useState<KitchenTicket[]>([]);

  const loadOrdersFromApi = useCallback(() => {
    if (!user?.restaurantId) return;
    staffApi
      .getAllOrders(user.restaurantId)
      .then((data) => {
        if (Array.isArray(data)) {
          const active: KitchenTicket[] = [];
          const completed: KitchenTicket[] = [];
          data.forEach((ord: any) => {
            const rawStatus = String(ord.status || '').toUpperCase();
            if (rawStatus === 'CANCELLED' || rawStatus === 'REJECTED') return;
            const ticket = mapOrderToTicket(ord);
            if (rawStatus === 'READY' || rawStatus === 'SERVED') {
              completed.push(ticket);
            } else {
              active.push(ticket);
            }
          });
          setTickets(active);
          setHistoryTickets(completed);
        }
      })
      .catch(() => { });
  }, [user?.restaurantId]);

  // Bump KOT ticket
  const handleBump = (ticketId: string) => {
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket) return;

    if (ticket.status === 'PENDING') {
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, status: 'COOKING' } : t))
      );
      showAlert('Kitchen Action', `${ticket.tableNumber} moved to COOKING.`);
      staffApi.updateOrderStatus(ticket.id, OrderStatus.PREPARING).catch((err) => {
        showAlert('Update Failed', err?.message || 'Could not update order status.');
        loadOrdersFromApi();
      });
    } else if (ticket.status === 'COOKING') {
      const completedTicket: KitchenTicket = { ...ticket, status: 'READY' };
      setTickets((prev) => prev.filter((t) => t.id !== ticketId));
      setHistoryTickets((prev) => [completedTicket, ...prev]);
      showAlert('Ticket Ready ✓', `${ticket.tableNumber} (${ticket.ticketNumber}) marked READY. Floor & Waiter alerted.`);
      staffApi.updateOrderStatus(ticket.id, OrderStatus.READY).catch((err) => {
        showAlert('Update Failed', err?.message || 'Could not mark ticket ready.');
        loadOrdersFromApi();
      });
    }
  };

  // Sync Live Orders & Socket Events
  useEffect(() => {
      if (!user?.restaurantId) return;
      loadOrdersFromApi();

          const socket = getStaffSocket();
          const handleNewOrder = (payload: any) => {
            const ord = payload?.order || payload;
            if (ord?.id) {
              const newTicket = mapOrderToTicket(ord);
              if (payload?.priority === 'HIGH') {
                newTicket.isUrgent = true;
              }
            setTickets((prev) => {
              const exists = prev.some((t) => t.id === newTicket.id);
              return exists ? prev.map((t) => (t.id === newTicket.id ? newTicket : t)) : [newTicket, ...prev];
            });
          } else {
            loadOrdersFromApi();
        }
      };

  const handleOrderUpdated = () => {
    loadOrdersFromApi();
  };

  const syncKitchenRoomAndOrders = () => {
    if (user?.restaurantId) {
      socket.emit(WsClientEvents.JOIN_RESTAURANT, {
        restaurantId: user.restaurantId,
        role: user.role,
      });
    }
    loadOrdersFromApi();
  };

  if (socket.connected) {
    syncKitchenRoomAndOrders();
  }
  socket.on('connect', syncKitchenRoomAndOrders);
  socket.on(WsServerEvents.NEW_ORDER, handleNewOrder);
  socket.on(WsServerEvents.ORDER_UPDATED, handleOrderUpdated);
  const pollTimer = setInterval(loadOrdersFromApi, 5000);
  return () => {
    clearInterval(pollTimer);
    socket.off('connect', syncKitchenRoomAndOrders);
    socket.off(WsServerEvents.NEW_ORDER, handleNewOrder);
    socket.off(WsServerEvents.ORDER_UPDATED, handleOrderUpdated);
  };
}, [user?.restaurantId, user?.role, loadOrdersFromApi]);

// Quick Recall / Restore Ticket back to Cooking
const handleRecallTicket = (ticket: KitchenTicket) => {
    confirmAction(
      'Recall KOT',
      `Move ${ticket.tableNumber} (${ticket.ticketNumber}) back to Cooking?`,
      'Recall',
      () => {
        setHistoryTickets((prev) => prev.filter((t) => t.id !== ticket.id));
        setTickets((prev) => [{ ...ticket, status: 'COOKING' }, ...prev]);
        showAlert('Recalled', `${ticket.ticketNumber} moved back to active queue.`);
        staffApi.updateOrderStatus(ticket.id, OrderStatus.PREPARING).catch((err) => {
          showAlert('Recall Failed', err?.message || 'Could not recall order in database.');
          loadOrdersFromApi();
        });
      }
    );
};

const stationOptions = useMemo(() => {
  const set = new Set<string>(['ALL']);
  tickets.forEach((t) => {
    t.items.forEach((i) => {
      if (i.station) set.add(i.station);
    });
  });
  return Array.from(set);
}, [tickets]);

// Filtered Tickets: Filter by user's assignedCategory if specific category assigned, plus live station filter
const filteredTickets = tickets.filter((t) => {
  const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
  const matchesStation =
    stationFilter === 'ALL' ||
    t.items.some((i) => (i.station || 'All') === stationFilter);
  const matchesAssigned =
    !user?.assignedCategory ||
    user?.assignedCategory === 'All Categories' ||
    t.items.some((i) => i.station === user?.assignedCategory);
  return matchesStatus && matchesStation && matchesAssigned;
});

// Bottom Navigation tabs definition matching Tavolo style
const navTabs: NavTabItem[] = [
  { key: 'ORDERS', label: 'Live KOT', iconType: 'orders', badge: tickets.length },
  { key: 'HISTORY', label: 'History', iconType: 'reports' },
  { key: 'SETTINGS', label: 'Settings', iconType: 'settings' },
];

if (!user) return null;

return (
  <SafeAreaView style={styles.safeArea}>
    <AppHeader
      restaurantName={user.restaurantName}
      outletLocation={user.outletLocation}
      userName={user.name}
      role={user.role}
      onProfilePress={() => setActiveNavTab('SETTINGS')}
      onLogout={logout}
    />

    <ScrollView style={styles.content} contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
      {/* ======================================================================== */}
      {/* VIEW 1: LIVE KITCHEN ORDER TICKETS (ORDERS)                              */}
      {/* ======================================================================== */}
      {activeNavTab === 'ORDERS' && (
        <View>
          {/* Screen Title & Live Stats Header */}
          <View style={styles.screenHeader}>
            <View style={styles.headerTitleRow}>
              <View>
                <Text style={styles.screenTitle}>KITCHEN ORDER TICKETS (KOT)</Text>
                <Text style={styles.screenSubtitle}>
                  {tickets.length} active tickets awaiting preparation or pickup
                </Text>
              </View>
              <View style={styles.liveKdsBadge}>
                <View style={styles.liveKdsDot} />
                <Text style={styles.liveKdsText}>LIVE KDS</Text>
              </View>
            </View>

            {/* Status Filter Chips (Tavolo Pill UI) */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
              {[
                { key: 'ALL', label: `ALL (${tickets.length})` },
                { key: 'PENDING', label: `PENDING (${tickets.filter((t) => t.status === 'PENDING').length})` },
                { key: 'COOKING', label: `COOKING (${tickets.filter((t) => t.status === 'COOKING').length})` },
              ].map((f) => {
                const isSelected = statusFilter === f.key;
                return (
                  <TouchableOpacity
                    key={f.key}
                    style={[styles.filterChip, isSelected && styles.filterChipActive]}
                    onPress={() => setStatusFilter(f.key as any)}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {f.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Station Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stationScroll}>
                {
                  stationOptions.map((stn) => {
                    const isSelected = stationFilter === stn;
                    return (
                      <TouchableOpacity
                        key={stn}
                        style={[styles.stationChip, isSelected && styles.stationChipActive]}
                        onPress={() => setStationFilter(stn)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.stationChipText, isSelected && styles.stationChipTextActive]}>
                          {stn === 'ALL' ? 'All Stations' : stn}
                        </Text>
                      </TouchableOpacity>
                    );
                  })
                }
              </ScrollView>
          </View>

          {/* Empty State */}
          {filteredTickets.length === 0 && (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>🍳</Text>
              <Text style={styles.emptyTitle}>All Orders Cleared!</Text>
              <Text style={styles.emptySubtitle}>No pending tickets at this time. Great job kitchen team!</Text>
            </View>
          )}

          {/* Tickets Grid */}
          <View style={styles.ticketList}>
            {filteredTickets.map((ticket) => {
              const isCooking = ticket.status === 'COOKING';
              const isUrgent = ticket.isUrgent;

              return (
                <View
                  key={ticket.id}
                  style={[
                    styles.ticketCard,
                    isCooking && styles.ticketCardCooking,
                    isUrgent && styles.ticketCardUrgent,
                  ]}
                >
                  {/* Top Row: Space, Ticket Number, Timer & Status */}
                  <View style={styles.ticketTop}>
                    <View>
                      <View style={styles.tableRow}>
                        <Text style={styles.ticketTable}>{ticket.tableNumber}</Text>
                        <View
                          style={[
                            styles.orderTypeBadge,
                            ticket.orderType === 'ROOM_SERVICE' && styles.orderTypeRoom,
                          ]}
                        >
                          <Text style={styles.orderTypeText}>
                            {ticket.orderType === 'ROOM_SERVICE' ? 'ROOM' : 'DINE-IN'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.ticketId}>
                        {ticket.ticketNumber} • Placed {ticket.createdAt} • By {ticket.serverName}
                      </Text>
                    </View>

                    <View style={styles.timeCol}>
                      <View style={[styles.timerBadge, isUrgent && styles.timerBadgeUrgent]}>
                        <Text style={[styles.timerText, isUrgent && styles.timerUrgent]}>
                          ⏱ {ticket.elapsedTime}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusBadge,
                          isCooking ? styles.statusBadgeCooking : styles.statusBadgePending,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusBadgeText,
                            isCooking ? styles.statusBadgeTextCooking : styles.statusBadgeTextPending,
                          ]}
                        >
                          {ticket.status}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Items List */}
                  <View style={styles.itemsList}>
                    {ticket.items.map((item, idx) => (
                      <View key={idx} style={styles.itemRow}>
                        <View style={styles.qtyBox}>
                          <Text style={styles.qtyText}>{item.qty}x</Text>
                        </View>
                        <View style={styles.itemCol}>
                          <View style={styles.itemNameRow}>
                            <Text style={styles.itemName}>{item.name}</Text>
                            {item.station && (
                              <Text style={styles.stationTag}>{item.station}</Text>
                            )}
                          </View>
                          {item.note && (
                            <View style={styles.noteWrapper}>
                              <Text style={styles.itemNote}>⚠️ NOTE: {item.note}</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    ))}
                  </View>

                  {/* Action Button: Start Cooking or Bump Ready */}
                  <TouchableOpacity
                    style={[
                      styles.actionBtn,
                      isCooking ? styles.actionBtnReady : styles.actionBtnStart,
                    ]}
                    onPress={() => handleBump(ticket.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.actionBtnText}>
                      {isCooking ? 'BUMP TICKET (ORDER READY) ✓' : 'START PREPARING →'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* ======================================================================== */}
      {/* VIEW 2: COMPLETED KOT HISTORY LOG                                        */}
      {/* ======================================================================== */}
      {activeNavTab === 'HISTORY' && (
        <View>
          <View style={styles.screenHeader}>
            <View style={styles.headerTitleRow}>
              <View>
                <Text style={styles.screenTitle}>COMPLETED KOT HISTORY</Text>
                <Text style={styles.screenSubtitle}>
                  {historyTickets.length} orders prepared and delivered during this shift
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.ticketList}>
              {
                historyTickets.length === 0 ? (
                  <View style={styles.emptyContainer}>
                    <Text style={styles.emptyIcon}>📋</Text>
                    <Text style={styles.emptyTitle}>No Completed Tickets Yet</Text>
                    <Text style={styles.emptySubtitle}>Completed and bumped kitchen orders will appear here.</Text>
                  </View>
                ) : historyTickets.map((ticket) => (
                  <View key={ticket.id} style={styles.historyCard}>
                    <View style={styles.ticketTop}>
                      <View>
                        <Text style={styles.ticketTable}>{ticket.tableNumber}</Text>
                        <Text style={styles.ticketId}>
                          {ticket.ticketNumber} • Handled in {ticket.elapsedTime} • By {ticket.serverName}
                        </Text>
                      </View>
                      <View style={styles.readyBadge}>
                        <Text style={styles.readyBadgeText}>COMPLETED ✓</Text>
                      </View>
                    </View>

                    <View style={styles.itemsList}>
                      {ticket.items.map((item, idx) => (
                        <View key={idx} style={styles.itemRow}>
                          <View style={styles.qtyBoxMuted}>
                            <Text style={styles.qtyTextMuted}>{item.qty}x</Text>
                          </View>
                          <Text style={styles.historyItemName}>{item.name}</Text>
                        </View>
                      ))}
                    </View>

                    <TouchableOpacity
                      style={styles.recallBtn}
                      onPress={() => handleRecallTicket(ticket)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.recallBtnText}>↺ RECALL TO KITCHEN QUEUE</Text>
                    </TouchableOpacity>
                  </View>
                ))
              }
            </View>
        </View>
      )}

      {/* ======================================================================== */}
      {/* VIEW 3: KITCHEN TERMINAL SETTINGS                                        */}
      {/* ======================================================================== */}
      {activeNavTab === 'SETTINGS' && (
        <View style={styles.settingsContainer}>
          <View style={styles.screenHeader}>
            <Text style={styles.screenTitle}>KITCHEN TERMINAL SETTINGS</Text>
            <Text style={styles.screenSubtitle}>Configure display station and audio alerts</Text>
          </View>

          {/* Kitchen Profile Card */}
          <View style={styles.settingsGroup}>
            <Text style={styles.groupTitle}>TERMINAL PROFILE</Text>
            <View style={styles.settingsCard}>
              <View style={styles.settingRow}>
                <Text style={styles.settingKey}>STATION OPERATOR</Text>
                <Text style={styles.settingVal}>{user.name}</Text>
              </View>
              <View style={styles.settingRow}>
                <Text style={styles.settingKey}>OPERATIONAL ROLE</Text>
                <Text style={[styles.settingVal, { color: '#2563EB' }]}>HEAD CHEF (KITCHEN)</Text>
              </View>
              <View style={styles.settingRow}>
                <Text style={styles.settingKey}>OUTLET</Text>
                <Text style={styles.settingVal}>{user.outletLocation || user.restaurantName}</Text>
              </View>
              <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                <Text style={styles.settingKey}>ASSIGNED CATEGORY / STATION</Text>
                <Text style={[styles.settingVal, { color: '#2563EB', fontWeight: 'bold' }]}>
                  {user.assignedCategory || 'All Categories (All Stations)'}
                </Text>
              </View>
            </View>
          </View>

          {/* Display & Sound Toggles */}
          <View style={styles.settingsGroup}>
            <Text style={styles.groupTitle}>KDS AUDIO & PRINTER HARDWARE</Text>
            <View style={styles.settingsCard}>
              <View style={styles.settingRow}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.settingKey}>CHIME SOUND ON NEW KOT</Text>
                  <Text style={styles.settingSubtext}>Play loud chime bell whenever new ticket fires</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleBtn, soundAlerts ? styles.toggleOn : styles.toggleOff]}
                  onPress={() => setSoundAlerts(!soundAlerts)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.toggleText, soundAlerts ? styles.toggleTextOn : styles.toggleTextOff]}>
                    {soundAlerts ? 'ENABLED' : 'DISABLED'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={styles.settingKey}>URGENT HIGHLIGHT AT 15M</Text>
                  <Text style={styles.settingSubtext}>Flash red border when ticket exceeds 15 minutes</Text>
                </View>
                <TouchableOpacity
                  style={[styles.toggleBtn, autoBumpUrgent ? styles.toggleOn : styles.toggleOff]}
                  onPress={() => setAutoBumpUrgent(!autoBumpUrgent)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.toggleText, autoBumpUrgent ? styles.toggleTextOn : styles.toggleTextOff]}>
                    {autoBumpUrgent ? 'ENABLED' : 'DISABLED'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          {/* Logout Action */}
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

    {/* Bottom Navigation (Live KOT, History, Stock 86, Settings) */}
    <CurvedBottomNav
      tabs={navTabs}
      activeKey={activeNavTab}
      onTabPress={(key) => {
        setActiveNavTab(key as any);
      }}
    />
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
    paddingBottom: 90,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  screenHeader: {
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  screenTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.5,
  },
  screenSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  liveKdsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 5,
  },
  liveKdsDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D97706',
  },
  liveKdsText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
    letterSpacing: 0.5,
  },
  filterScroll: {
    gap: 8,
    paddingBottom: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  filterChipActive: {
    borderColor: '#111827',
    borderWidth: 2,
    backgroundColor: '#FFFFFF',
  },
  filterChipText: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '600',
  },
  filterChipTextActive: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#111827',
    fontWeight: '700',
  },
  stationScroll: {
    gap: 6,
    paddingTop: 4,
  },
  stationChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
  },
  stationChipActive: {
    backgroundColor: '#2563EB',
  },
  stationChipText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#6B7280',
    fontWeight: '600',
  },
  stationChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  emptyContainer: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  emptySubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  ticketList: {
    gap: 12,
  },
  ticketCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 14,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  ticketCardCooking: {
    borderColor: '#2563EB',
    borderWidth: 1.5,
  },
  ticketCardUrgent: {
    borderColor: '#DC2626',
    borderLeftWidth: 5,
  },
  ticketTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    paddingBottom: 10,
    marginBottom: 12,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ticketTable: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  orderTypeBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  orderTypeRoom: {
    backgroundColor: '#FDF2F8',
  },
  orderTypeText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.5,
  },
  ticketId: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 3,
  },
  timeCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  timerBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  timerBadgeUrgent: {
    backgroundColor: '#FEE2E2',
  },
  timerText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  timerUrgent: {
    color: '#DC2626',
  },
  statusBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadgePending: {
    backgroundColor: '#FEF3C7',
  },
  statusBadgeCooking: {
    backgroundColor: '#DBEAFE',
  },
  statusBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  statusBadgeTextPending: {
    color: '#B45309',
  },
  statusBadgeTextCooking: {
    color: '#1E40AF',
  },
  itemsList: {
    gap: 10,
    marginBottom: 14,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  qtyBox: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
    marginRight: 10,
    marginTop: 1,
  },
  qtyText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '800',
    color: '#111827',
  },
  itemCol: {
    flex: 1,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  itemName: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  stationTag: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#9CA3AF',
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  noteWrapper: {
    backgroundColor: '#FEF2F2',
    borderLeftWidth: 3,
    borderLeftColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 3,
    marginTop: 4,
  },
  itemNote: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#DC2626',
    fontWeight: '600',
  },
  actionBtn: {
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnStart: {
    backgroundColor: '#111827',
  },
  actionBtnReady: {
    backgroundColor: '#2563EB',
  },
  actionBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 14,
    opacity: 0.9,
  },
  readyBadge: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  readyBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '800',
    color: '#065F46',
    letterSpacing: 0.5,
  },
  qtyBoxMuted: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  qtyTextMuted: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#6B7280',
    fontWeight: '700',
  },
  historyItemName: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#4B5563',
  },
  recallBtn: {
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  recallBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
    letterSpacing: 0.5,
  },
  inventoryList: {
    gap: 10,
  },
  inventoryCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inventoryCard86: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FFF7ED',
  },
  inventoryInfo: {
    flex: 1,
    paddingRight: 10,
  },
  inventoryName: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  inventorySub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  invStatusPill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  invStatusPill86: {
    backgroundColor: '#FEE2E2',
  },
  invStatusText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#065F46',
  },
  invStatusText86: {
    color: '#B91C1C',
  },
  toggle86Btn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  toggle86BtnNormal: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  toggle86BtnActive: {
    backgroundColor: '#DC2626',
  },
  toggle86Text: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#374151',
    letterSpacing: 0.5,
  },
  toggle86TextActive: {
    color: '#FFFFFF',
  },
  settingsContainer: {
    gap: 16,
  },
  settingsGroup: {
    marginBottom: 8,
  },
  groupTitle: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  settingsCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  settingKey: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    letterSpacing: 0.5,
  },
  settingSubtext: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#9CA3AF',
    marginTop: 2,
  },
  settingVal: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#111827',
    fontWeight: '600',
  },
  toggleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  toggleOn: {
    backgroundColor: '#D1FAE5',
  },
  toggleOff: {
    backgroundColor: '#F3F4F6',
  },
  toggleText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  toggleTextOn: {
    color: '#065F46',
  },
  toggleTextOff: {
    color: '#9CA3AF',
  },
  logoutSection: {
    marginTop: 12,
  },
  logoutFullBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutFullBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
    letterSpacing: 0.6,
  },
});
