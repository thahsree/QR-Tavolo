import React from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import LoginScreen from './src/screens/LoginScreen';
import OwnerDashboardScreen from './src/screens/OwnerDashboardScreen';
import BillerScreen from './src/screens/BillerScreen';
import KitchenScreen from './src/screens/KitchenScreen';

function AppContent() {
  const { user } = useAuth();

  // 1. Not Authenticated -> Phone OTP Login Screen
  if (!user) {
    return <LoginScreen />;
  }

  // 2. Dynamic Role-Based Access Control: Owner, Biller, Kitchen
  switch (user.role) {
    case 'OWNER':
      return <OwnerDashboardScreen />;
    case 'BILLER':
      return <BillerScreen />;
    case 'KITCHEN':
      return <KitchenScreen />;
    default:
      return <BillerScreen />;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <View style={styles.root}>
        <StatusBar style="dark" />
        <AppContent />
      </View>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
});
