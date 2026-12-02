import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import { AuthenticatedUser, ManagedStaffMember, AppRole } from '../types/auth';
import { staffApi, getStaffSocket } from '../services/api';
import { WsClientEvents } from '@tavolo/shared-types';

const AUTH_STORAGE_KEY = 'tavolo_staff_auth_user_v1';

function loadPersistedUser(): AuthenticatedUser | null {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw) as AuthenticatedUser;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

function savePersistedUser(user: AuthenticatedUser | null) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      if (user) {
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
      } else {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }
}

interface AuthContextType {
  user: AuthenticatedUser | null;
  staffList: ManagedStaffMember[];
  loginWithPhoneOtp: (phone: string, otp: string) => Promise<boolean>;
  logout: () => void;
  addStaffMember: (name: string, phone: string, role: 'BILLER' | 'KITCHEN', assignedCategory?: string) => Promise<boolean>;
  deleteStaffMember: (id: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthenticatedUser | null>(() => loadPersistedUser());
  const [staffList, setStaffList] = useState<ManagedStaffMember[]>([]);

  // Sync live staff directory & join Socket.IO room when authenticated
  useEffect(() => {
      if (!user) {
        setStaffList([]);
        return;
      }

      if (user.role === 'OWNER') {
        staffApi
          .getStaff(user.restaurantId)
          .then((data) => {
              if (data && Array.isArray(data)) {
                const mappedStaff: ManagedStaffMember[] = data.map((s: any) => ({
                  id: s.id,
                  name: s.name,
                  phone: s.phone,
                  role: s.role === 'KITCHEN' ? 'KITCHEN' : 'BILLER',
                  assignedCategory: s.assignedCategory,
                  isActive: s.isActive ?? true,
                  joinedAt: new Date(s.createdAt || Date.now()).toLocaleDateString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  }),
                }));
                setStaffList(mappedStaff);
              }
            })
          .catch(() => { });
      }

        if (user.restaurantId) {
          const socket = getStaffSocket();
          const joinRestaurantRoom = () => {
            socket.emit(WsClientEvents.JOIN_RESTAURANT, {
              restaurantId: user.restaurantId,
              role: user.role,
            });
          };
          if (socket.connected) {
            joinRestaurantRoom();
          }
          socket.on('connect', joinRestaurantRoom);
          return () => {
            socket.off('connect', joinRestaurantRoom);
          };
        }
      }, [user]);

  const loginWithPhoneOtp = async (phone: string, otp: string): Promise<boolean> => {
    const cleanPhone = phone.trim().replace(/\s+/g, '');

    try {
      const res = await staffApi.verifyOtp(cleanPhone, otp || '1234');
      if (res && res.user) {
        const apiRole = res.user.role;
        const mappedRole: AppRole =
          apiRole === 'OWNER' || apiRole === 'SECONDARY_ADMIN'
            ? 'OWNER'
            : apiRole === 'KITCHEN'
              ? 'KITCHEN'
              : 'BILLER';

        const loggedInUser: AuthenticatedUser = {
          id: res.user.id,
          name: res.user.name,
          phone: res.user.phone,
          role: mappedRole,
          restaurantId: res.user.restaurantId,
          restaurantName: res.user.restaurantName || '',
          restaurantSlug: res.user.restaurantSlug || '',
          restaurantCurrency: res.user.restaurantCurrency || 'INR',
          restaurantTaxPercentage:
            typeof res.user.restaurantTaxPercentage === 'number'
              ? res.user.restaurantTaxPercentage
              : undefined,
          restaurantContactPhone: res.user.restaurantContactPhone || res.user.phone || null,
          outletLocation: res.user.outletLocation || res.user.restaurantName || '',
        };
        setUser(loggedInUser);
        savePersistedUser(loggedInUser);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    setStaffList([]);
    savePersistedUser(null);
  };

  const addStaffMember = async (
    name: string,
    phone: string,
    role: 'BILLER' | 'KITCHEN',
    assignedCategory?: string
  ): Promise<boolean> => {
    const cleanPhone = phone.trim();
    if (!name.trim() || !cleanPhone || !user?.restaurantId) return false;

    const formattedPhone = cleanPhone.startsWith('+91') ? cleanPhone : `+91${cleanPhone}`;

    try {
      const created = await staffApi.createStaff({
        restaurantId: user.restaurantId,
        name: name.trim(),
        phone: formattedPhone,
        role,
        pinOrCode: '1234',
      });

      const newStaff: ManagedStaffMember = {
        id: created.id,
        name: created.name,
        phone: created.phone,
        role,
        assignedCategory: role === 'KITCHEN' ? (assignedCategory || 'All Categories') : undefined,
        isActive: created.isActive ?? true,
        joinedAt: new Date(created.createdAt || Date.now()).toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      };

      setStaffList((prev) => [newStaff, ...prev]);
      return true;
    } catch {
      return false;
    }
  };

  const deleteStaffMember = async (id: string) => {
    await staffApi.deleteStaff(id);
    setStaffList((prev) => prev.filter((s) => s.id !== id));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        staffList,
        loginWithPhoneOtp,
        logout,
        addStaffMember,
        deleteStaffMember,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
