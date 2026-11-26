import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  SafeAreaView,
  Image,
  Platform,
} from 'react-native';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';
import { showAlert, confirmAction } from '../../utils/platformAlert';

export interface EditableMenuItem {
  id: string;
  name: string;
  price: number;
  cat?: string;
  category?: string;
  isVeg?: boolean;
  imageUri?: string;
  imageUrl?: string;
}

interface AddItemModalProps {
  visible: boolean;
  initialData?: EditableMenuItem | null;
  onClose: () => void;
  onAddItem: (
    name: string,
    price: number,
    category: string,
    isVeg: boolean,
    imageUri?: string
  ) => Promise<boolean | void> | boolean | void;
  onUpdateItem?: (
    id: string,
    name: string,
    price: number,
    category: string,
    isVeg: boolean,
    imageUri?: string | null
  ) => Promise<boolean | void> | boolean | void;
  onDeleteItem?: (id: string, name: string) => Promise<boolean | void> | boolean | void;
}

const DEFAULT_CATEGORIES = [
  'None',
  'Starters',
  'Main Courses',
  'Breads & Rice',
  'Beverages & Drinks',
  'Desserts',
];

const TAX_RATES = ['Exempted (0%)', 'GST @ 5%', 'GST @ 12%', 'GST @ 18%'];

// Sample Preset Dishes for instant testing across devices
const PRESET_DISH_IMAGES = [
  { label: 'Ghee Roast / Chicken', uri: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400&q=80' },
  { label: 'Goan Fish Curry', uri: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=400&q=80' },
  { label: 'Paneer Tikka', uri: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=400&q=80' },
  { label: 'Biryani Bowl', uri: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=400&q=80' },
  { label: 'Garlic Naan', uri: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=400&q=80' },
  { label: 'Cocktail / Drink', uri: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?w=400&q=80' },
];

export const AddItemModal: React.FC<AddItemModalProps> = ({
  visible,
  initialData,
  onClose,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
}) => {
  const isEditing = Boolean(initialData);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('None');
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [newCustomCat, setNewCustomCat] = useState('');
  const [taxRate, setTaxRate] = useState('GST @ 5%');
  const [stock, setStock] = useState('');
  const [isVeg, setIsVeg] = useState(false);
  const [imageUri, setImageUri] = useState<string | null>(null);

  // Pickers / Modals
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const [isTaxPickerOpen, setIsTaxPickerOpen] = useState(false);
  const [isImagePickerModalOpen, setIsImagePickerModalOpen] = useState(false);
  const [customImageUrl, setCustomImageUrl] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = () => {
    setName('');
    setPrice('');
    setCategory('None');
    setTaxRate('GST @ 5%');
    setStock('');
    setIsVeg(false);
    setImageUri(null);
    setNewCustomCat('');
    setCustomImageUrl('');
  };

  useEffect(() => {
    if (visible && initialData) {
      const resolvedCat = initialData.cat || initialData.category || 'Uncategorized';
      if (resolvedCat) {
        setCategories((prev) => (prev.includes(resolvedCat) ? prev : [...prev, resolvedCat]));
      }
      setName(initialData.name || '');
      setPrice(initialData.price !== undefined && initialData.price !== null ? String(initialData.price) : '');
      setCategory(resolvedCat || 'None');
      setTaxRate('GST @ 5%');
      setStock('');
      setIsVeg(Boolean(initialData.isVeg));
      setImageUri(initialData.imageUri || initialData.imageUrl || null);
      setNewCustomCat('');
      setCustomImageUrl('');
    } else if (!visible || !initialData) {
      resetForm();
    }
  }, [visible, initialData]);

  const validateAndSave = async (): Promise<boolean> => {
    if (isSubmitting) return false;
    if (!name.trim()) {
      showAlert('Required Field', 'Please enter Item Name');
      return false;
    }
    const numPrice = parseFloat(price);
    if (isNaN(numPrice) || numPrice <= 0) {
      showAlert('Required Field', 'Please enter a valid Sale Price (e.g. 380)');
      return false;
    }

    const assignedCat = category === 'None' ? 'Uncategorized' : category;
    setIsSubmitting(true);
    try {
      if (isEditing && initialData && onUpdateItem) {
        const result = await onUpdateItem(
          initialData.id,
          name.trim(),
          numPrice,
          assignedCat,
          isVeg,
          imageUri ?? null
        );
        return result !== false;
      }
      const result = await onAddItem(name.trim(), numPrice, assignedCat, isVeg, imageUri || undefined);
      return result !== false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveItem = async () => {
    if (await validateAndSave()) {
      resetForm();
      onClose();
    }
  };

  const handleSaveAndNew = async () => {
    if (await validateAndSave()) {
      resetForm();
    }
  };

  const handleDelete = () => {
    if (!initialData || !onDeleteItem || isSubmitting) return;
    confirmAction(
      'Delete Menu Item',
      `Are you sure you want to delete "${initialData.name}" from the menu?`,
      'Delete',
      async () => {
        setIsSubmitting(true);
        try {
          const result = await onDeleteItem(initialData.id, initialData.name);
          if (result !== false) {
            resetForm();
            onClose();
          }
        } finally {
          setIsSubmitting(false);
        }
      }
    );
  };

  // Image Upload Handler
  const triggerNativeOrWebFilePicker = () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = (e: any) => {
        const file = e.target.files?.[0];
        if (file) {
          const reader = new FileReader();
          reader.onload = (event) => {
            if (event.target?.result) {
              setImageUri(event.target.result as string);
              setIsImagePickerModalOpen(false);
              showAlert('Image Attached', `${file.name} uploaded successfully.`);
            }
          };
          reader.readAsDataURL(file);
        }
      };
      input.click();
    } else {
      // Open selector dialog with choices
      setIsImagePickerModalOpen(true);
    }
  };

  const handleAddCustomCategory = () => {
    const trimmed = newCustomCat.trim();
    if (!trimmed) {
      showAlert('Invalid Category', 'Please enter a category name');
      return;
    }
    if (!categories.includes(trimmed)) {
      setCategories((prev) => [...prev, trimmed]);
    }
    setCategory(trimmed);
    setNewCustomCat('');
    setIsCategoryPickerOpen(false);
    showAlert('Category Added', `"${trimmed}" created and selected.`);
  };

  // Standard Chevron Down Component (Vertically centered at standard level)
  const StandardChevron = () => (
    <View style={styles.chevronBox}>
      <View style={styles.chevronArrow} />
    </View>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <SafeAreaView style={styles.safeArea}>
        {/* Full Screen Top Navigation Header */}
        <View style={styles.topHeader}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={onClose}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            activeOpacity={0.7}
          >
            <View style={styles.backArrowBox}>
              <View style={styles.backChevron} />
            </View>
          </TouchableOpacity>

          <Text style={styles.headerTitle}>{isEditing ? 'Edit Item' : 'Add Item'}</Text>
        </View>

        {/* Scrollable Form Body */}
        <ScrollView
          style={styles.formScroll}
          contentContainerStyle={styles.formContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* 1. Item Name * */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>
              Item Name <Text style={styles.asterisk}>*</Text>
            </Text>
            <View style={styles.inputCard}>
              <TextInput
                style={styles.textInput}
                placeholder="Tap to Enter"
                placeholderTextColor="#9CA3AF"
                value={name}
                onChangeText={setName}
              />
            </View>
          </View>

          {/* 2. Item Image Upload Card */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Item Image</Text>
            <TouchableOpacity
              style={[styles.imageUploadCard, imageUri ? styles.imageUploadCardActive : null]}
              onPress={() => setIsImagePickerModalOpen(true)}
              activeOpacity={0.7}
            >
              {imageUri ? (
                <View style={styles.previewImageContainer}>
                  <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="cover" />
                  <View style={styles.changeImagePill}>
                    <Text style={styles.changeImageText}>Change / Remove Image</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.uploadPlaceholder}>
                  {/* Photo with Plus outline icon */}
                  <View style={styles.pictureIconBox}>
                    <Text style={styles.pictureIcon}>🖼️⁺</Text>
                  </View>
                  <Text style={styles.uploadText}>Upload Item Image</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* 3. Item Category Dropdown with Custom Category Option */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Item Category</Text>
            <TouchableOpacity
              style={styles.dropdownCard}
              onPress={() => setIsCategoryPickerOpen(true)}
              activeOpacity={0.7}
            >
              <Text style={category === 'None' ? styles.dropdownPlaceholder : styles.dropdownValue}>
                {category}
              </Text>
              <StandardChevron />
            </TouchableOpacity>
          </View>

          {/* 4. Sale Price (Clean standard input without tax dropdown) */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Sale Price</Text>
            <View style={styles.inputCard}>
              <TextInput
                style={styles.textInput}
                placeholder="Tap to Enter"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={price}
                onChangeText={setPrice}
              />
            </View>
          </View>

          {/* 5. Tax Percentage Dropdown */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Tax Percentage</Text>
            <TouchableOpacity
              style={styles.dropdownCard}
              onPress={() => setIsTaxPickerOpen(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.dropdownValue}>{taxRate}</Text>
              <StandardChevron />
            </TouchableOpacity>
          </View>

          {/* 6. Current Stock Input */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Current Stock</Text>
            <View style={styles.inputCard}>
              <TextInput
                style={styles.textInput}
                placeholder="Tap to Enter"
                placeholderTextColor="#9CA3AF"
                keyboardType="numeric"
                value={stock}
                onChangeText={setStock}
              />
            </View>
          </View>

          {/* 7. Dietary Tag (Veg / Non-Veg) */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Dietary Classification</Text>
            <View style={styles.dietRow}>
              <TouchableOpacity
                style={[styles.dietChip, !isVeg && styles.dietChipActiveNonVeg]}
                onPress={() => setIsVeg(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dietChipText, !isVeg && styles.dietChipTextActiveNonVeg]}>
                  🔴 Non-Vegetarian
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.dietChip, isVeg && styles.dietChipActiveVeg]}
                onPress={() => setIsVeg(true)}
                activeOpacity={0.7}
              >
                <Text style={[styles.dietChipText, isVeg && styles.dietChipTextActiveVeg]}>
                  🟢 Vegetarian
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={{ height: 30 }} />
        </ScrollView>

        {/* Docked Bottom Action Footer */}
        <View style={styles.bottomBar}>
          {isEditing ? (
            <>
              {onDeleteItem && (
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={handleDelete}
                  disabled={isSubmitting}
                  activeOpacity={0.75}
                >
                  <Text style={styles.deleteBtnText}>Delete Item</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.saveItemBtn, name.trim() && price.trim() ? styles.saveItemBtnActive : null]}
                onPress={handleSaveItem}
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                <Text style={styles.saveItemBtnText}>
                  {isSubmitting ? 'Saving...' : 'Update Item'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                style={styles.saveNewBtn}
                onPress={handleSaveAndNew}
                disabled={isSubmitting}
                activeOpacity={0.7}
              >
                <Text style={styles.saveNewBtnText}>Save & New</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveItemBtn, name.trim() && price.trim() ? styles.saveItemBtnActive : null]}
                onPress={handleSaveItem}
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                <Text style={styles.saveItemBtnText}>
                  {isSubmitting ? 'Saving...' : 'Save Item'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* MODAL 1: Category Picker with Custom Category Addition */}
        <Modal visible={isCategoryPickerOpen} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.pickerCard}>
              <Text style={styles.pickerHeaderTitle}>Select Item Category</Text>

              {/* Add Custom Category Row */}
              <View style={styles.addCustomCatRow}>
                <TextInput
                  style={styles.customCatInput}
                  placeholder="+ Add new category (e.g. Soups)"
                  placeholderTextColor="#9CA3AF"
                  value={newCustomCat}
                  onChangeText={setNewCustomCat}
                  onSubmitEditing={handleAddCustomCategory}
                />
                <TouchableOpacity
                  style={styles.customCatAddBtn}
                  onPress={handleAddCustomCategory}
                  activeOpacity={0.7}
                >
                  <Text style={styles.customCatAddBtnText}>+ ADD</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
                {categories.map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.pickerOption, category === cat && styles.pickerOptionActive]}
                    onPress={() => {
                      setCategory(cat);
                      setIsCategoryPickerOpen(false);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.pickerOptionText, category === cat && styles.pickerOptionTextActive]}>
                      {cat}
                    </Text>
                    {category === cat && <Text style={styles.checkMark}>✓</Text>}
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <TouchableOpacity
                style={styles.pickerCloseBtn}
                onPress={() => setIsCategoryPickerOpen(false)}
              >
                <Text style={styles.pickerCloseText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* MODAL 2: Tax Percentage Picker */}
        <Modal visible={isTaxPickerOpen} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.pickerCard}>
              <Text style={styles.pickerHeaderTitle}>Select Tax Percentage</Text>
              {TAX_RATES.map((rate) => (
                <TouchableOpacity
                  key={rate}
                  style={[styles.pickerOption, taxRate === rate && styles.pickerOptionActive]}
                  onPress={() => {
                    setTaxRate(rate);
                    setIsTaxPickerOpen(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.pickerOptionText, taxRate === rate && styles.pickerOptionTextActive]}>
                    {rate}
                  </Text>
                  {taxRate === rate && <Text style={styles.checkMark}>✓</Text>}
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={styles.pickerCloseBtn}
                onPress={() => setIsTaxPickerOpen(false)}
              >
                <Text style={styles.pickerCloseText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* MODAL 3: Image Upload & Preset Picker */}
        <Modal visible={isImagePickerModalOpen} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={[styles.pickerCard, { maxWidth: 360 }]}>
              <Text style={styles.pickerHeaderTitle}>Upload Dish Image</Text>

              {/* Action 1: Device File Picker */}
              <TouchableOpacity
                style={styles.uploadChoiceBtn}
                onPress={triggerNativeOrWebFilePicker}
                activeOpacity={0.7}
              >
                <Text style={styles.uploadChoiceIcon}>📁</Text>
                <View>
                  <Text style={styles.uploadChoiceTitle}>Choose from Device / Gallery</Text>
                  <Text style={styles.uploadChoiceSub}>Upload JPG, PNG or WebP image</Text>
                </View>
              </TouchableOpacity>

              <Text style={styles.presetSectionTitle}>OR CHOOSE SAMPLE DISH PHOTO:</Text>
              <View style={styles.presetGrid}>
                {PRESET_DISH_IMAGES.map((preset, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.presetItem}
                    onPress={() => {
                      setImageUri(preset.uri);
                      setIsImagePickerModalOpen(false);
                      showAlert('Photo Selected', `${preset.label} image attached.`);
                    }}
                    activeOpacity={0.7}
                  >
                    <Image source={{ uri: preset.uri }} style={styles.presetImage} />
                    <Text style={styles.presetLabel} numberOfLines={1}>
                      {preset.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* URL Input */}
              <View style={styles.urlInputRow}>
                <TextInput
                  style={styles.urlInput}
                  placeholder="Or paste web image URL..."
                  placeholderTextColor="#9CA3AF"
                  value={customImageUrl}
                  onChangeText={setCustomImageUrl}
                />
                <TouchableOpacity
                  style={styles.urlApplyBtn}
                  onPress={() => {
                    if (customImageUrl.trim()) {
                      setImageUri(customImageUrl.trim());
                      setCustomImageUrl('');
                      setIsImagePickerModalOpen(false);
                      showAlert('Image Set', 'Custom image URL applied.');
                    }
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.urlApplyText}>SET</Text>
                </TouchableOpacity>
              </View>

              {imageUri && (
                <TouchableOpacity
                  style={styles.removePhotoBtn}
                  onPress={() => {
                    setImageUri(null);
                    setIsImagePickerModalOpen(false);
                  }}
                >
                  <Text style={styles.removePhotoText}>Remove Current Photo</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.pickerCloseBtn}
                onPress={() => setIsImagePickerModalOpen(false)}
              >
                <Text style={styles.pickerCloseText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    paddingRight: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backArrowBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    width: 10,
    height: 10,
    borderLeftWidth: 2.4,
    borderBottomWidth: 2.4,
    borderColor: '#111827',
    transform: [{ rotate: '45deg' }],
    marginLeft: 3,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },

  /* Form Body */
  formScroll: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  formContainer: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 20,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#4B5563',
    marginBottom: 8,
  },
  asterisk: {
    color: '#E11D23',
    fontWeight: 'bold',
  },

  /* Card Inputs */
  inputCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    height: 48,
    justifyContent: 'center',
  },
  textInput: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#111827',
  },

  /* Image Upload Card */
  imageUploadCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  imageUploadCardActive: {
    borderColor: '#D1D5DB',
  },
  uploadPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pictureIconBox: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  pictureIcon: {
    fontSize: 24,
  },
  uploadText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#6B7280',
  },
  previewImageContainer: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  changeImagePill: {
    position: 'absolute',
    bottom: 8,
    backgroundColor: 'rgba(17, 24, 39, 0.75)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
  },
  changeImageText: {
    fontFamily: FONTS.medium,
    fontSize: 11,
    color: '#FFFFFF',
  },

  /* Dropdown Cards */
  dropdownCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownValue: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#111827',
  },
  dropdownPlaceholder: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#6B7280',
  },

  /* Standard Level Downward Chevron */
  chevronBox: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronArrow: {
    width: 7,
    height: 7,
    borderRightWidth: 1.8,
    borderBottomWidth: 1.8,
    borderColor: '#6B7280',
    transform: [{ rotate: '45deg' }],
    marginTop: -3,
  },

  /* Dietary Tag Chips */
  dietRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dietChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  dietChipActiveVeg: {
    borderColor: '#059669',
    backgroundColor: '#ECFDF5',
  },
  dietChipActiveNonVeg: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  dietChipText: {
    fontFamily: FONTS.medium,
    fontSize: 12,
    color: '#6B7280',
  },
  dietChipTextActiveVeg: {
    color: '#059669',
    fontWeight: 'bold',
  },
  dietChipTextActiveNonVeg: {
    color: '#DC2626',
    fontWeight: 'bold',
  },

  /* Docked Bottom Action Bar */
  bottomBar: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    backgroundColor: '#FFFFFF',
  },
  saveNewBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveNewBtnText: {
    fontFamily: FONTS.medium,
    fontSize: 13,
    color: '#6B7280',
  },
  deleteBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
  },
  saveItemBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveItemBtnActive: {
    backgroundColor: '#2563EB',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  saveItemBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },

  /* Picker Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  pickerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  pickerHeaderTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    color: '#111827',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  addCustomCatRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  customCatInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#111827',
  },
  customCatAddBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 6,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  customCatAddBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  pickerOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F9FAFB',
  },
  pickerOptionActive: {
    backgroundColor: '#F3F4F6',
    borderRadius: 6,
  },
  pickerOptionText: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#374151',
  },
  pickerOptionTextActive: {
    fontFamily: FONTS.bold,
    color: '#111827',
  },
  checkMark: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  pickerCloseBtn: {
    marginTop: 10,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
  },
  pickerCloseText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: '#4B5563',
  },

  /* Image Picker Specific Styles */
  uploadChoiceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#F9FAFB',
    marginBottom: 12,
  },
  uploadChoiceIcon: {
    fontSize: 22,
  },
  uploadChoiceTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    color: '#111827',
  },
  uploadChoiceSub: {
    fontFamily: FONTS.regular,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 1,
  },
  presetSectionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    color: '#6B7280',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  presetItem: {
    width: '31%',
    alignItems: 'center',
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingBottom: 4,
  },
  presetImage: {
    width: '100%',
    height: 52,
    marginBottom: 2,
  },
  presetLabel: {
    fontFamily: FONTS.regular,
    fontSize: 9,
    color: '#4B5563',
    paddingHorizontal: 2,
  },
  urlInputRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  urlInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 11,
    color: '#111827',
  },
  urlApplyBtn: {
    backgroundColor: '#111827',
    paddingHorizontal: 12,
    borderRadius: 6,
    justifyContent: 'center',
  },
  urlApplyText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  removePhotoBtn: {
    paddingVertical: 8,
    alignItems: 'center',
    marginBottom: 4,
  },
  removePhotoText: {
    fontSize: 11,
    color: '#DC2626',
    fontWeight: 'bold',
  },
});
