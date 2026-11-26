import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';

export interface WaiterAlert {
  id: string;
  tableNumber: string;
  type: string;
  detail: string;
  time: string;
}

interface AlertSectionProps {
  alerts: WaiterAlert[];
  onAttend: (id: string) => void;
}

export const AlertSection: React.FC<AlertSectionProps> = ({ alerts, onAttend }) => {
  if (alerts.length === 0) return null;

  return (
    <View style={styles.alertSection}>
      <Text style={styles.sectionTitleAlert}>🚨 ACTIVE CALLS ({alerts.length})</Text>
      {alerts.map((item) => (
        <View key={item.id} style={styles.alertCard}>
          <View>
            <Text style={styles.alertTitle}>
              Table {item.tableNumber} • {item.type}
            </Text>
            <Text style={styles.alertDetail}>
              {item.detail} • {item.time}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.attendBtn}
            onPress={() => onAttend(item.id)}
          >
            <Text style={styles.attendBtnText}>Attend ✓</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  alertSection: {
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FEE2E2',
    borderRadius: 16,
    padding: 12,
    marginBottom: 20,
  },
  sectionTitleAlert: {
    color: '#E11D23',
    fontSize: 11,
    fontWeight: '900',
    marginBottom: 10,
  },
  alertCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  alertTitle: { fontSize: 12, fontWeight: '800', color: '#111111' },
  alertDetail: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  attendBtn: {
    backgroundColor: '#111111',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  attendBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
