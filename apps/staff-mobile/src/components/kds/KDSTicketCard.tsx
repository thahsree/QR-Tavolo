import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';

export interface TicketItem {
  name: string;
  quantity: number;
  notes?: string;
}

export interface KDSTicket {
  id: string;
  ticketNumber: string;
  tableNumber: string;
  timeElapsed: string;
  urgency: 'NORMAL' | 'AMBER' | 'RED';
  items: TicketItem[];
  status: 'QUEUED' | 'COOKING';
}

interface KDSTicketCardProps {
  ticket: KDSTicket;
  onBump: (id: string) => void;
}

export const KDSTicketCard: React.FC<KDSTicketCardProps> = ({ ticket, onBump }) => {
  const isAmber = ticket.urgency === 'AMBER';
  const isRed = ticket.urgency === 'RED';

  return (
    <View
      style={[
        styles.ticketCard,
        isAmber && styles.ticketCardAmber,
        isRed && styles.ticketCardRed,
      ]}
    >
      {/* Top Header */}
      <View style={styles.ticketHeader}>
        <View>
          <Text style={styles.ticketNumText}>{ticket.ticketNumber}</Text>
          <Text style={styles.tableText}>{ticket.tableNumber}</Text>
        </View>
        <View
          style={[
            styles.timerBadge,
            isAmber && styles.timerBadgeAmber,
            isRed && styles.timerBadgeRed,
          ]}
        >
          <Text style={[styles.timerText, isRed && styles.timerTextWhite]}>
            ⏱️ {ticket.timeElapsed}
          </Text>
        </View>
      </View>

      {/* Items List */}
      <View style={styles.itemsList}>
        {ticket.items.map((item, idx) => (
          <View key={idx} style={styles.itemRow}>
            <Text style={styles.itemQuantity}>{item.quantity}x</Text>
            <View style={styles.itemDetails}>
              <Text style={styles.itemName}>{item.name}</Text>
              {item.notes && <Text style={styles.itemNotes}>• {item.notes}</Text>}
            </View>
          </View>
        ))}
      </View>

      {/* Bump Button */}
      <TouchableOpacity
        style={[
          styles.bumpBtn,
          ticket.status === 'COOKING' && styles.bumpBtnReady,
          isRed && styles.bumpBtnRed,
        ]}
        onPress={() => onBump(ticket.id)}
      >
        <Text style={styles.bumpBtnText}>
          {ticket.status === 'QUEUED' ? 'START PREPARING →' : 'MARK READY (PING WAITER) ✓'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  ticketCard: {
    width: 280,
    backgroundColor: '#18181B',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#27272A',
    padding: 16,
    marginRight: 16,
    justifyContent: 'space-between',
  },
  ticketCardAmber: { borderColor: '#F59E0B', borderWidth: 2 },
  ticketCardRed: { borderColor: '#E11D23', borderWidth: 2 },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
    paddingBottom: 10,
  },
  ticketNumText: { color: '#A1A1AA', fontSize: 12, fontWeight: '700' },
  tableText: { color: '#FFFFFF', fontSize: 18, fontWeight: '900' },
  timerBadge: {
    backgroundColor: '#27272A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  timerBadgeAmber: { backgroundColor: '#451A03' },
  timerBadgeRed: { backgroundColor: '#E11D23' },
  timerText: { color: '#E4E4E7', fontSize: 11, fontWeight: '800', fontFamily: 'monospace' },
  timerTextWhite: { color: '#FFFFFF' },
  itemsList: { paddingVertical: 14 },
  itemRow: { flexDirection: 'row', marginBottom: 12 },
  itemQuantity: { color: '#E11D23', fontSize: 15, fontWeight: '900', width: 28 },
  itemDetails: { flex: 1 },
  itemName: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  itemNotes: { color: '#FBBF24', fontSize: 11, fontStyle: 'italic', marginTop: 2 },
  bumpBtn: {
    backgroundColor: '#27272A',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  bumpBtnReady: { backgroundColor: '#F59E0B' },
  bumpBtnRed: { backgroundColor: '#E11D23' },
  bumpBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
});
