import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { ManagedStaffMember } from '../../types/auth';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';
import { confirmAction } from '../../utils/platformAlert';

interface StaffListCardProps {
  staff: ManagedStaffMember;
  onDelete: (id: string) => void;
}

export const StaffListCard: React.FC<StaffListCardProps> = ({ staff, onDelete }) => {
    const getRoleBadge = (role: ManagedStaffMember['role']) => {
      switch (role) {
        case 'BILLER':
          return { label: 'BILLER / POS', color: COLORS.success, bg: COLORS.successLight, border: COLORS.successBorder };
        case 'KITCHEN':
          return { label: 'KITCHEN', color: COLORS.warning, bg: COLORS.warningLight, border: COLORS.warningBorder };
        default:
          return { label: role, color: COLORS.textSecondary, bg: '#F3F4F6', border: COLORS.border };
      }
    };

    const badge = getRoleBadge(staff.role);

    const confirmDelete = () => {
      confirmAction(
        'Revoke Staff Access',
        `Revoke access for ${staff.name} (${staff.phone})? They will immediately be signed out and unable to log in.`,
        'Revoke Access',
        () => onDelete(staff.id)
      );
    };

    return (
      <View style={styles.card}>
        <View style={styles.infoCol}>
          <View style={styles.nameRow}>
            <Text style={styles.nameText}>{staff.name}</Text>
              <View style={[styles.roleBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
                <Text style={[styles.roleText, { color: badge.color }]}>{badge.label}</Text>
              </View>
            </View>

            {staff.role === 'KITCHEN' && staff.assignedCategory && (
              <View style={styles.stationBadge}>
                <Text style={styles.stationText}>Station: {staff.assignedCategory}</Text>
              </View>
            )}

            <Text style={styles.phoneText}>{staff.phone}</Text>
            <Text style={styles.dateText}>Registered {staff.joinedAt}</Text>
          </View>

          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={confirmDelete}
            activeOpacity={0.7}
          >
            <Text style={styles.deleteBtnText}>REMOVE</Text>
          </TouchableOpacity>
        </View>
        );
};

        const styles = StyleSheet.create({
          card: {
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 4,
        padding: 12,
        marginBottom: 8,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
  },
        infoCol: {
          flex: 1,
        marginRight: 12,
  },
        nameRow: {
          flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
  },
        nameText: {
          fontFamily: FONTS.bold,
        fontSize: 14,
        fontWeight: '700',
        color: COLORS.textPrimary,
  },
        roleBadge: {
          borderWidth: 1,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 3,
  },
        roleText: {
          fontFamily: FONTS.bold,
        fontSize: 9,
        fontWeight: '700',
        letterSpacing: 0.5,
  },
  stationBadge: {
    backgroundColor: '#EFF6FF',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
    marginBottom: 2,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  stationText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#2563EB',
  },
        phoneText: {
          fontFamily: FONTS.regular,
        fontSize: 12,
        color: COLORS.textSecondary,
        marginTop: 2,
  },
        dateText: {
          fontFamily: FONTS.regular,
        fontSize: 11,
        color: COLORS.textMuted,
        marginTop: 2,
  },
        deleteBtn: {
          borderWidth: 1,
          borderColor: '#FECACA',
          backgroundColor: '#FEF2F2',
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderRadius: 4,
        },
        deleteBtnText: {
          fontFamily: FONTS.bold,
          fontSize: 10,
          fontWeight: '700',
          color: '#DC2626',
          letterSpacing: 0.5,
        },
});
