import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

interface WaiterHeaderProps {
  serverName: string;
  restaurantName: string;
}

export const WaiterHeader: React.FC<WaiterHeaderProps> = ({
  serverName,
  restaurantName,
}) => {
  return (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.brandBadge}>
          <Text style={styles.brandBadgeText}>STAFF</Text>
        </View>
        <Text style={styles.headerTitle}>Floor Waiter</Text>
      </View>
      <Text style={styles.serverInfo}>
        {serverName} • {restaurantName}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#111111',
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  brandBadge: {
    backgroundColor: '#E11D23',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 8,
  },
  brandBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  headerTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  serverInfo: { color: '#9CA3AF', fontSize: 11 },
});
