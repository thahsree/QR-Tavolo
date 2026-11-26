import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';

interface KDSHeaderProps {
  stationName: string;
  ticketCount: number;
  onOpen86Stock: () => void;
}

export const KDSHeader: React.FC<KDSHeaderProps> = ({
  stationName,
  ticketCount,
  onOpen86Stock,
}) => {
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <View style={styles.kdsBadge}>
          <Text style={styles.kdsBadgeText}>KDS TABLET</Text>
        </View>
        <Text style={styles.headerTitle}>{stationName}</Text>
        <Text style={styles.ticketCount}>{ticketCount} Active Tickets</Text>
      </View>

      <TouchableOpacity
        style={styles.stockToggleBtn}
        onPress={onOpen86Stock}
      >
        <Text style={styles.stockToggleText}>⚡ 86 Stock Control</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#18181B',
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#27272A',
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  kdsBadge: {
    backgroundColor: '#E11D23',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginRight: 10,
  },
  kdsBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  headerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginRight: 12 },
  ticketCount: { color: '#A1A1AA', fontSize: 12 },
  stockToggleBtn: {
    backgroundColor: '#27272A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#3F3F46',
  },
  stockToggleText: { color: '#F4F4F5', fontSize: 12, fontWeight: '700' },
});
