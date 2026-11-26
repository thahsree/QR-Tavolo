import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Modal,
  Alert,
} from 'react-native';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';
import { showAlert } from '../../utils/platformAlert';

interface AddStaffModalProps {
  visible: boolean;
  categories?: string[];
  onClose: () => void;
  onAdd: (name: string, phone: string, role: 'BILLER' | 'KITCHEN', assignedCategory?: string) => void;
}

export const AddStaffModal: React.FC<AddStaffModalProps> = ({
  visible,
  categories = ['Starters', 'Main Courses', 'Breads', 'Beverages', 'Desserts', 'Tandoor', 'Main Grill', 'Curry'],
  onClose,
  onAdd,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'BILLER' | 'KITCHEN'>('BILLER');
  const [selectedCategory, setSelectedCategory] = useState<string>('All Categories');

  const handleSubmit = () => {
    if (!name.trim()) {
      showAlert('Required Field', 'Please enter the staff member full name');
      return;
    }
    if (!phone.trim() || phone.trim().length < 10) {
      showAlert('Required Field', 'Please enter a valid 10-digit mobile number');
      return;
    }

    onAdd(
      name.trim(),
      phone.trim(),
      role,
      role === 'KITCHEN' ? selectedCategory : undefined
    );
    setName('');
    setPhone('');
    setRole('BILLER');
    setSelectedCategory('All Categories');
    onClose();
  };

  return (
      <Modal visible={visible} animationType="fade" transparent>
        <View style={styles.overlay}>
            <View style={styles.dialog}>
              {/* Header */}
              <View style={styles.header}>
                <View>
                  <Text style={styles.title}>REGISTER NEW STAFF MEMBER</Text>
                  <Text style={styles.subtitle}>
                    Staff signs in directly using their phone number and OTP.
                  </Text>
                </View>
                  <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Text style={styles.closeBtnText}>✕</Text>
                  </TouchableOpacity>
              </View>

              {/* Form Fields */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>FULL NAME</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Ramesh Kumar"
                  placeholderTextColor={COLORS.textLight}
                  value={name}
                  onChangeText={setName}
                />
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>MOBILE PHONE NUMBER</Text>
                <View style={styles.phoneRow}>
                  <View style={styles.prefixBox}>
                    <Text style={styles.prefixText}>+91</Text>
                  </View>
                  <TextInput
                    style={styles.phoneInput}
                    placeholder="98200 00003"
                    placeholderTextColor={COLORS.textLight}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>ASSIGNED OPERATIONAL ROLE</Text>
                <View style={styles.roleGrid}>
                  {[
                    { key: 'BILLER', label: 'BILLER / POS', desc: 'Table Floor, Invoices & Bill Settlement' },
                    { key: 'KITCHEN', label: 'KITCHEN STAFF', desc: 'Live KOT Tickets, Timers & Order Bumping' },
                  ].map((item) => {
                    const isSelected = role === item.key;
                    return (
                      <TouchableOpacity
                        key={item.key}
                        style={[styles.roleOption, isSelected && styles.roleOptionActive]}
                        onPress={() => setRole(item.key as any)}
                        activeOpacity={0.7}
                      >
                        <View style={styles.roleRadioRow}>
                          <View style={[styles.radioCircle, isSelected && styles.radioCircleActive]}>
                            {isSelected && <View style={styles.radioInner} />}
                          </View>
                          <View style={styles.roleTextCol}>
                            <Text style={[styles.roleTitle, isSelected && styles.roleTitleActive]}>
                              {item.label}
                            </Text>
                            <Text style={styles.roleDesc}>{item.desc}</Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Kitchen Station / Menu Category Notification Assignment */}
              {role === 'KITCHEN' && (
                <View style={styles.formGroup}>
                  <View style={styles.categoryHeaderRow}>
                    <Text style={styles.label}>ASSIGNED MENU CATEGORY / STATION</Text>
                    <Text style={styles.categorySubLabel}>Notifies when order arrives from this category</Text>
                  </View>
                  <View style={styles.categoryPillsWrapper}>
                    {['All Categories', ...categories].map((cat) => {
                      const isCatSelected = selectedCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          style={[
                            styles.categoryPill,
                            isCatSelected && styles.categoryPillActive,
                          ]}
                          onPress={() => setSelectedCategory(cat)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.categoryPillText,
                              isCatSelected && styles.categoryPillTextActive,
                            ]}
                          >
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Buttons */}
              <View style={styles.buttonRow}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.7}>
                  <Text style={styles.cancelBtnText}>CANCEL</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.submitBtn} onPress={handleSubmit} activeOpacity={0.8}>
                  <Text style={styles.submitBtnText}>SAVE & ASSIGN ACCESS</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
      </Modal>
      );
};

      const styles = StyleSheet.create({
        overlay: {
        flex: 1,
      backgroundColor: 'rgba(17, 24, 39, 0.6)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: 16,
  },
      dialog: {
        backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 6,
      padding: 20,
      width: '100%',
      maxWidth: 480,
  },
      header: {
        flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
  },
      title: {
        fontFamily: FONTS.bold,
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.textPrimary,
      letterSpacing: 0.8,
  },
      subtitle: {
        fontFamily: FONTS.regular,
      fontSize: 12,
      color: COLORS.textMuted,
      marginTop: 2,
  },
      closeBtn: {
        padding: 4,
  },
      closeBtnText: {
        fontFamily: FONTS.bold,
      fontSize: 14,
      color: COLORS.textMuted,
  },
      formGroup: {
        marginBottom: 14,
  },
      label: {
        fontFamily: FONTS.bold,
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.textSecondary,
      letterSpacing: 0.5,
      marginBottom: 6,
  },
      input: {
        borderWidth: 1,
      borderColor: COLORS.borderStrong,
      borderRadius: 4,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontFamily: FONTS.regular,
      fontSize: 13,
      color: COLORS.textPrimary,
      backgroundColor: '#FFFFFF',
  },
      phoneRow: {
        flexDirection: 'row',
  },
      prefixBox: {
        backgroundColor: '#F3F4F6',
      borderWidth: 1,
      borderRightWidth: 0,
      borderColor: COLORS.borderStrong,
      borderTopLeftRadius: 4,
      borderBottomLeftRadius: 4,
      paddingHorizontal: 12,
      justifyContent: 'center',
      alignItems: 'center',
  },
      prefixText: {
        fontFamily: FONTS.bold,
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.textPrimary,
  },
      phoneInput: {
        flex: 1,
      borderWidth: 1,
      borderColor: COLORS.borderStrong,
      borderTopRightRadius: 4,
      borderBottomRightRadius: 4,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontFamily: FONTS.regular,
      fontSize: 13,
      color: COLORS.textPrimary,
      backgroundColor: '#FFFFFF',
  },
      roleGrid: {
        gap: 6,
  },
      roleOption: {
        borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 4,
      padding: 10,
      backgroundColor: '#FFFFFF',
  },
  roleOptionActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  categoryHeaderRow: {
    marginBottom: 6,
  },
  categorySubLabel: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: -4,
    marginBottom: 6,
  },
  categoryPillsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  categoryPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  categoryPillActive: {
    backgroundColor: '#2563EB',
    borderColor: '#1D4ED8',
  },
  categoryPillText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#4B5563',
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
  },
  roleRadioRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  radioCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    marginTop: 2,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioCircleActive: {
    borderColor: '#2563EB',
  },
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#2563EB',
  },
  roleTextCol: {
    flex: 1,
  },
  roleTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: 0.4,
  },
  roleTitleActive: {
    color: '#2563EB',
  },
  roleDesc: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cancelBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 0.5,
  },
  submitBtn: {
    backgroundColor: '#2563EB', // Blue submit button
    borderRadius: 4,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
  },
      submitBtnText: {
        fontFamily: FONTS.bold,
      fontSize: 12,
      fontWeight: '700',
      color: '#FFFFFF',
      letterSpacing: 0.5,
  },
});
