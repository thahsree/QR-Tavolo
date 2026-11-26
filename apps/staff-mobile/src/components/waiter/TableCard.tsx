import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';

export interface TableStatus {
  id: string;
  tableNumber: string;
  status: 'VACANT' | 'COOKING' | 'READY' | 'CALLING';
  amount?: string;
  note?: string;
}

interface TableCardProps {
  table: TableStatus;
  onMarkServed: (id: string) => void;
  onSelectTable?: (id: string) => void;
}

export const TableCard: React.FC<TableCardProps> = ({
  table,
  onMarkServed,
  onSelectTable,
}) => {
  const isReady = table.status === 'READY';
  const isCalling = table.status === 'CALLING';

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onSelectTable?.(table.id)}
      style={[
        styles.card,
        isReady && styles.cardReady,
        isCalling && styles.cardCalling,
      ]}
    >
      <View style={styles.header}>
        <Text style={styles.tableNum}>Table {table.tableNumber}</Text>
        <View
          style={[
            styles.badge,
            isReady && styles.badgeReady,
            isCalling && styles.badgeCalling,
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              (isReady || isCalling) && styles.badgeTextWhite,
            ]}
          >
            {table.status}
          </Text>
        </View>
      </View>

      {table.amount && <Text style={styles.amount}>{table.amount}</Text>}
      {table.note && <Text style={styles.note}>{table.note}</Text>}

      {isReady && (
        <TouchableOpacity
          style={styles.serveBtn}
          onPress={() => onMarkServed(table.id)}
        >
          <Text style={styles.serveBtnText}>Mark Served ✓</Text>
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  cardReady: { borderColor: '#16A34A', borderWidth: 2 },
  cardCalling: { borderColor: '#E11D23', borderWidth: 2, backgroundColor: '#FFF5F5' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tableNum: { fontSize: 14, fontWeight: '800', color: '#111111' },
  badge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgeReady: { backgroundColor: '#16A34A' },
  badgeCalling: { backgroundColor: '#E11D23' },
  badgeText: { fontSize: 9, fontWeight: '800', color: '#4B5563' },
  badgeTextWhite: { color: '#FFFFFF' },
  amount: { fontSize: 12, fontWeight: '800', color: '#111111', marginTop: 8 },
  note: { fontSize: 10, color: '#16A34A', fontWeight: '700', marginTop: 4 },
  serveBtn: {
    backgroundColor: '#16A34A',
    borderRadius: 8,
    paddingVertical: 6,
    alignItems: 'center',
    marginTop: 8,
  },
  serveBtnText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
});
