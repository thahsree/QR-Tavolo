import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';
import { showAlert } from '../../utils/platformAlert';

export interface EditableSpaceData {
  id: string;
  type?: 'TABLE' | 'ROOM';
  tableNumber: string;
  sectionName: string;
  capacity?: number;
  floorNumber?: string;
}

interface AddTableModalProps {
  visible: boolean;
  initialData?: EditableSpaceData | null;
  onClose: () => void;
  onAdd: (
    type: 'TABLE' | 'ROOM',
    tableNumber: string,
    sectionName: string,
    capacity?: number,
    floorNumber?: string
  ) => void | Promise<void>;
}

export const AddTableModal: React.FC<AddTableModalProps> = ({
  visible,
  initialData,
  onClose,
  onAdd,
}) => {
  const isEditing = Boolean(initialData);
  const [spaceType, setSpaceType] = useState<'TABLE' | 'ROOM'>('TABLE');
  const [tableNumber, setTableNumber] = useState('');
  const [sectionName, setSectionName] = useState('Main Dining');
  const [capacity, setCapacity] = useState('4');
  const [floorNumber, setFloorNumber] = useState('1');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      if (initialData) {
        const type = initialData.type || 'TABLE';
        setSpaceType(type);
        setTableNumber(initialData.tableNumber || '');
        setSectionName(initialData.sectionName || 'Main Dining');
        setCapacity(String(initialData.capacity || 4));
        setFloorNumber(initialData.floorNumber || '1');
      } else {
        setSpaceType('TABLE');
        setTableNumber('');
        setSectionName('Main Dining');
        setCapacity('4');
        setFloorNumber('1');
      }
      setIsSaving(false);
    }
  }, [visible, initialData]);

  const handleSubmit = async () => {
    const cleanNum = tableNumber.trim();
    if (!cleanNum) {
      showAlert(
        'Required Field',
        spaceType === 'ROOM'
          ? 'Please enter a room number (e.g. 101 or Suite-2B)'
          : 'Please enter a table number (e.g. 05 or T-11)'
      );
      return;
    }

    setIsSaving(true);
    try {
      if (spaceType === 'ROOM') {
        const cleanFloor = floorNumber.trim() || '1';
        await Promise.resolve(onAdd('ROOM', cleanNum, `Floor ${cleanFloor}`, 2, cleanFloor));
      } else {
        const seats = parseInt(capacity, 10) || 4;
        await Promise.resolve(onAdd('TABLE', cleanNum, sectionName, seats, undefined));
      }
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent>
      <View style={styles.overlay}>
        <View style={styles.dialog}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>
                {isEditing
                  ? spaceType === 'ROOM'
                    ? 'EDIT HOTEL ROOM'
                    : 'EDIT DINING TABLE'
                  : spaceType === 'ROOM'
                  ? 'REGISTER HOTEL ROOM'
                  : 'ADD DINING TABLE'}
              </Text>
              <Text style={styles.subtitle}>
                {isEditing
                  ? 'Update table or room details synced to the database.'
                  : spaceType === 'ROOM'
                  ? 'A room-service QR code will be generated.'
                  : 'A unique diner ordering QR code will be generated.'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Type Selector: Table vs Hotel Room */}
          <View style={styles.typeSelectorRow}>
            <TouchableOpacity
              style={[styles.typeTab, spaceType === 'TABLE' && styles.typeTabActive]}
              onPress={() => setSpaceType('TABLE')}
              activeOpacity={0.7}
            >
              <Text style={[styles.typeTabText, spaceType === 'TABLE' && styles.typeTabTextActive]}>
                🍽️ Dining Table
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.typeTab, spaceType === 'ROOM' && styles.typeTabActive]}
              onPress={() => setSpaceType('ROOM')}
              activeOpacity={0.7}
            >
              <Text style={[styles.typeTabText, spaceType === 'ROOM' && styles.typeTabTextActive]}>
                🏨 Hotel Room
              </Text>
            </TouchableOpacity>
          </View>

          {/* Table / Room Number */}
          <View style={styles.formGroup}>
            <Text style={styles.label}>
              {spaceType === 'ROOM' ? 'ROOM NUMBER' : 'TABLE NUMBER / CODE'}
            </Text>
            <TextInput
              style={styles.input}
              placeholder={spaceType === 'ROOM' ? 'e.g. 101 or 204' : 'e.g. 11 or T-11'}
              placeholderTextColor={COLORS.textLight}
              value={tableNumber}
              onChangeText={setTableNumber}
              autoFocus={true}
            />
          </View>

          {/* If ROOM: Floor Number */}
          {spaceType === 'ROOM' ? (
            <View style={styles.formGroup}>
              <Text style={styles.label}>FLOOR NUMBER</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 1, 2, 3 or Ground Floor"
                placeholderTextColor={COLORS.textLight}
                value={floorNumber}
                onChangeText={setFloorNumber}
              />
              <View style={styles.quickFloorChipsRow}>
                {['1', '2', '3', '4', 'Ground'].map((f) => (
                  <TouchableOpacity
                    key={f}
                    style={[
                      styles.quickFloorChip,
                      floorNumber === f && styles.quickFloorChipActive,
                    ]}
                    onPress={() => setFloorNumber(f)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.quickFloorChipText,
                        floorNumber === f && styles.quickFloorChipTextActive,
                      ]}
                    >
                      {f === 'Ground' ? 'G Floor' : `Floor ${f}`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : (
            /* If TABLE: Dining Section and Seating Capacity */
            <>
              <View style={styles.formGroup}>
                <Text style={styles.label}>SECTION / DINING ZONE</Text>
                <View style={styles.sectionRow}>
                  {['Main Dining', 'Patio / Outdoor', 'Rooftop Bar', 'Indoor AC'].map((sec) => (
                    <TouchableOpacity
                      key={sec}
                      style={[styles.sectionChip, sectionName === sec && styles.sectionChipActive]}
                      onPress={() => setSectionName(sec)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.sectionChipText, sectionName === sec && styles.sectionChipTextActive]}>
                        {sec}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.label}>SEATING CAPACITY</Text>
                <TextInput
                  style={styles.input}
                  placeholder="4"
                  placeholderTextColor={COLORS.textLight}
                  keyboardType="number-pad"
                  value={capacity}
                  onChangeText={setCapacity}
                />
              </View>
            </>
          )}

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.7}>
              <Text style={styles.cancelBtnText}>CANCEL</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.submitBtn, isSaving && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={isSaving}
              activeOpacity={0.8}
            >
              <Text style={styles.submitBtnText}>
                {isSaving
                  ? 'SAVING...'
                  : isEditing
                  ? 'SAVE CHANGES'
                  : spaceType === 'ROOM'
                  ? 'GENERATE QR & CREATE ROOM'
                  : 'GENERATE QR & CREATE TABLE'}
              </Text>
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
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    padding: 20,
    width: '100%',
    maxWidth: 440,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  title: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.6,
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  closeBtn: {
    padding: 4,
  },
  closeBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: '#6B7280',
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  typeTab: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeTabActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
  },
  typeTabText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  typeTabTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
  formGroup: {
    marginBottom: 14,
  },
  label: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  quickFloorChipsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    flexWrap: 'wrap',
  },
  quickFloorChip: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickFloorChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
    borderWidth: 1.5,
  },
  quickFloorChipText: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#4B5563',
  },
  quickFloorChipTextActive: {
    color: '#2563EB',
    fontWeight: '700',
  },
  sectionRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  sectionChip: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#F9FAFB',
  },
  sectionChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
  },
  sectionChipText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#4B5563',
  },
  sectionChipTextActive: {
    color: '#2563EB',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  cancelBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
    letterSpacing: 0.5,
  },
  submitBtn: {
    backgroundColor: '#2563EB',
    borderRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  submitBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
});
