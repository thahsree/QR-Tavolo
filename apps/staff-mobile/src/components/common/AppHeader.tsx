import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { AppRole } from '../../types/auth';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';

interface AppHeaderProps {
  restaurantName: string;
  outletLocation?: string;
  userName: string;
  role: AppRole;
  outlets?: string[];
  selectedOutlet?: string;
  onSelectOutlet?: (outlet: string) => void;
  onProfilePress?: () => void;
  onLogout?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  restaurantName,
  outletLocation,
  userName,
  role,
  outlets,
  selectedOutlet,
  onSelectOutlet,
  onProfilePress,
  onLogout,
}) => {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const currentOutlet = selectedOutlet || outletLocation || restaurantName;
  const outletOptions = outlets && outlets.length > 0 ? outlets : [currentOutlet];

  // Extract first letter of name for profile avatar (e.g., "M" or "S")
  const initialLetter = (userName.trim().charAt(0) || 'M').toUpperCase();

  const handleSelect = (outlet: string) => {
    if (onSelectOutlet) {
      onSelectOutlet(outlet);
    }
    setIsDropdownOpen(false);
  };

  const handleProfilePress = () => {
    if (onProfilePress) {
      onProfilePress();
    } else if (onLogout) {
      onLogout();
    }
  };

  const canSwitchOutlet = role === 'OWNER';

  return (
    <View style={styles.header}>
      {/* Left Side: Restaurant Name with Dropdown Caret (Only clickable for OWNER/ADMIN) */}
      <TouchableOpacity
        style={styles.dropdownTrigger}
        onPress={() => {
          if (canSwitchOutlet) {
            setIsDropdownOpen(true);
          }
        }}
        activeOpacity={canSwitchOutlet ? 0.7 : 1}
        disabled={!canSwitchOutlet}
      >
        <View style={styles.nameRow}>
          <Text style={styles.restaurantName} numberOfLines={1}>
            {restaurantName}
          </Text>
          {/* Downward Caret (Chevron) only shown for Admin/Owner */}
          {canSwitchOutlet && (
            <View style={styles.caretBox}>
              <View style={styles.caret} />
            </View>
          )}
        </View>
        <Text style={styles.outletSubtitle} numberOfLines={1}>
          {currentOutlet}
        </Text>
      </TouchableOpacity>

      {/* Right Side: Circular Profile Icon (Navigates to Settings on click) */}
      <TouchableOpacity
        style={styles.profileAvatar}
        onPress={handleProfilePress}
        activeOpacity={0.7}
      >
        <Text style={styles.profileInitial}>{initialLetter}</Text>
      </TouchableOpacity>

      {/* Outlet Selection Dropdown Modal */}
      <Modal visible={isDropdownOpen} transparent animationType="fade">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setIsDropdownOpen(false)}
        >
          <View style={styles.dropdownCard}>
            <View style={styles.dropdownHeader}>
              <Text style={styles.dropdownHeaderTitle}>SWITCH OUTLET LOCATION</Text>
              <Text style={styles.dropdownHeaderSub}>Select an active branch for {restaurantName}</Text>
            </View>

            <View style={styles.outletList}>
                {
                  outletOptions.map((out) => {
                    const isSelected = currentOutlet === out;
                    return (
                      <TouchableOpacity
                        key={out}
                        style={[styles.outletItem, isSelected && styles.outletItemActive]}
                        onPress={() => handleSelect(out)}
                        activeOpacity={0.7}
                      >
                        <View style={styles.outletRow}>
                          <View style={[styles.outletRadio, isSelected && styles.outletRadioActive]}>
                            {isSelected && <View style={styles.outletRadioInner} />}
                          </View>
                          <Text style={[styles.outletText, isSelected && styles.outletTextActive]}>
                            {out}
                          </Text>
                        </View>
                        {isSelected && (
                          <Text style={styles.activeCheckText}>ACTIVE</Text>
                        )}
                      </TouchableOpacity>
                    );
                  })
                }
            </View>

            <TouchableOpacity
              style={styles.closeDropdownBtn}
              onPress={() => setIsDropdownOpen(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.closeDropdownText}>CLOSE</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dropdownTrigger: {
    flex: 1,
    marginRight: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  restaurantName: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  caretBox: {
    width: 14,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caret: {
    width: 0,
    height: 0,
    borderLeftWidth: 4.5,
    borderRightWidth: 4.5,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#374151',
  },
  outletSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  profileAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInitial: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },

  /* Dropdown Modal Styles */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
    justifyContent: 'flex-start',
    paddingTop: 60,
    paddingHorizontal: 16,
  },
  dropdownCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  dropdownHeader: {
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  dropdownHeaderTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.6,
  },
  dropdownHeaderSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 2,
  },
  outletList: {
    gap: 6,
  },
  outletItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
  },
  outletItemActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  outletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  outletRadio: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outletRadioActive: {
    borderColor: '#2563EB',
  },
  outletRadioInner: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#2563EB',
  },
  outletText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  outletTextActive: {
    color: '#111827',
  },
  activeCheckText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#2563EB',
    letterSpacing: 0.5,
  },
  closeDropdownBtn: {
    marginTop: 12,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
  },
  closeDropdownText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
    letterSpacing: 0.5,
  },
});
