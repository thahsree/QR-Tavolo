import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { TavoloLogo } from '../components/common/TavoloLogo';
import { FONTS } from '../theme/typography';
import { COLORS } from '../theme/colors';

export default function LoginScreen() {
  const { loginWithPhoneOtp } = useAuth();
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSendOtp = () => {
    const clean = phone.trim().replace(/\s+/g, '');
    if (!clean || clean.length < 10) {
      Alert.alert('Invalid Number', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setOtpSent(true);
    setOtp('1234'); // Auto-fill test code for rapid evaluation
  };

  const handleVerify = async () => {
    setIsSubmitting(true);
    try {
      const success = await loginWithPhoneOtp(phone, otp);
      if (!success) {
        Alert.alert(
          'Access Denied',
          'This mobile number is not registered for any active restaurant role. Please contact your restaurant owner to be added to the staff directory.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoPhone: string) => {
    setPhone(demoPhone.replace('+91', ''));
    setOtp('1234');
    setOtpSent(true);
    await loginWithPhoneOtp(demoPhone, '1234');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardContainer}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* TAVOLO Platform Logo & Brand Header */}
          <View style={styles.brandContainer}>
            <TavoloLogo size="md" showTagline={false} />
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.portalBadge}>PARTNER TERMINAL</Text>
              <View style={styles.dividerLine} />
            </View>
          </View>

          {/* Authentication Card (Black, Red & White Design) */}
          <View style={styles.authCard}>
            <View style={styles.cardHeaderRow}>
              <View style={styles.redIndicator} />
              <View>
                <Text style={styles.cardTitle}>STAFF & OWNER LOGIN</Text>
                <Text style={styles.cardSubtitle}>
                  Sign in with registered mobile number & OTP
                </Text>
              </View>
            </View>

            {/* Mobile Number Field */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>MOBILE NUMBER</Text>
              <View style={styles.phoneInputRow}>
                <View style={styles.prefixBox}>
                  <Text style={styles.prefixText}>+91</Text>
                </View>
                <TextInput
                  style={styles.phoneInput}
                  placeholder="98200 00001"
                  placeholderTextColor={COLORS.textLight}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={(val) => {
                    setPhone(val);
                    if (otpSent) setOtpSent(false);
                  }}
                />
              </View>
            </View>

            {/* OTP Input Field */}
            {otpSent && (
              <View style={styles.formGroup}>
                <View style={styles.otpHeader}>
                  <Text style={styles.label}>ONE-TIME PASSWORD (OTP)</Text>
                  <Text style={styles.demoOtpHint}>Demo Code: 1234</Text>
                </View>
                <TextInput
                  style={styles.otpInput}
                  placeholder="1234"
                  placeholderTextColor={COLORS.textLight}
                  keyboardType="number-pad"
                  maxLength={4}
                  value={otp}
                  onChangeText={setOtp}
                />
              </View>
            )}

            {/* Submit Action Button */}
            {!otpSent ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={handleSendOtp}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryBtnText}>REQUEST VERIFICATION OTP →</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
                onPress={handleVerify}
                disabled={isSubmitting}
                activeOpacity={0.8}
              >
                <Text style={styles.primaryBtnText}>
                  {isSubmitting ? 'AUTHENTICATING...' : 'VERIFY & ENTER RESTAURANT APP →'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Quick Demo Access Accounts */}
          <View style={styles.demoSection}>
            <View style={styles.demoHeader}>
              <Text style={styles.demoTitle}>QUICK 1-TAP DEMO ACCOUNTS</Text>
              <Text style={styles.demoSub}>
                Tap to simulate instant login under assigned restaurant roles:
              </Text>
            </View>

            <View style={styles.demoList}>
              {/* Owner Account */}
              <TouchableOpacity
                style={[styles.demoCard, styles.demoCardOwner]}
                onPress={() => handleQuickDemoLogin('+919820000001')}
                activeOpacity={0.7}
              >
                <View style={styles.demoBadgeOwner}>
                  <Text style={styles.demoBadgeOwnerText}>OWNER</Text>
                </View>
                <View style={styles.demoTextCol}>
                  <Text style={styles.demoName}>Sameer Vernekar</Text>
                  <Text style={styles.demoMeta}>+91 98200 00001 • Master Dashboard & Staff</Text>
                </View>
              </TouchableOpacity>

              {/* Biller / POS */}
              <TouchableOpacity
                style={styles.demoCard}
                onPress={() => handleQuickDemoLogin('+919820000003')}
                activeOpacity={0.7}
              >
                <View style={styles.demoBadgeBiller}>
                  <Text style={styles.demoBadgeBillerText}>BILLER</Text>
                </View>
                <View style={styles.demoTextCol}>
                  <Text style={styles.demoName}>Ramesh Kumar</Text>
                  <Text style={styles.demoMeta}>+91 98200 00003 • Tables POS & Bill Settlement</Text>
                </View>
              </TouchableOpacity>

              {/* Kitchen */}
              <TouchableOpacity
                style={styles.demoCard}
                onPress={() => handleQuickDemoLogin('+919820000004')}
                activeOpacity={0.7}
              >
                <View style={styles.demoBadgeKitchen}>
                  <Text style={styles.demoBadgeKitchenText}>KITCHEN</Text>
                </View>
                <View style={styles.demoTextCol}>
                  <Text style={styles.demoName}>Chef Antonio</Text>
                  <Text style={styles.demoMeta}>+91 98200 00004 • Live KOT Ticket Bumping</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Footer Notice */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              POWERED BY TAVOLO PLATFORM • SECURED WITH 256-BIT ENCRYPTION
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 28,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  brandContainer: {
    alignItems: 'center',
    marginBottom: 24,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    width: '80%',
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  portalBadge: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#111827',
    paddingHorizontal: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  authCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 6,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
    marginBottom: 24,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
    gap: 10,
  },
  redIndicator: {
    width: 4,
    height: 32,
    backgroundColor: COLORS.primary,
    borderRadius: 2,
  },
  cardTitle: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.8,
  },
  cardSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  phoneInputRow: {
    flexDirection: 'row',
  },
  prefixBox: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderRightWidth: 0,
    borderColor: '#111827',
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
    color: '#FFFFFF',
  },
  phoneInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: '#111827',
    backgroundColor: '#FFFFFF',
  },
  otpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  demoOtpHint: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#059669',
  },
  otpInput: {
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: '#FEF2F2',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONTS.bold,
    fontSize: 18,
    letterSpacing: 8,
    textAlign: 'center',
    color: '#111827',
  },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  demoSection: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 18,
  },
  demoHeader: {
    marginBottom: 12,
  },
  demoTitle: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  demoSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 2,
  },
  demoList: {
    gap: 8,
  },
  demoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    padding: 10,
  },
  demoCardOwner: {
    borderColor: COLORS.primaryBorder,
    backgroundColor: '#FFFDFD',
  },
  demoBadgeOwner: {
    backgroundColor: COLORS.primary,
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginRight: 10,
    minWidth: 58,
    alignItems: 'center',
  },
  demoBadgeOwnerText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  demoBadgeAdmin: {
    backgroundColor: '#111827',
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginRight: 10,
    minWidth: 58,
    alignItems: 'center',
  },
  demoBadgeAdminText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  demoBadgeBiller: {
    backgroundColor: '#059669',
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginRight: 10,
    minWidth: 58,
    alignItems: 'center',
  },
  demoBadgeBillerText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  demoBadgeKitchen: {
    backgroundColor: '#D97706',
    borderRadius: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    marginRight: 10,
    minWidth: 58,
    alignItems: 'center',
  },
  demoBadgeKitchenText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  demoTextCol: {
    flex: 1,
  },
  demoName: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  demoMeta: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  footer: {
    marginTop: 24,
    alignItems: 'center',
  },
  footerText: {
    fontFamily: FONTS.regular,
    fontSize: 9,
    color: '#9CA3AF',
    letterSpacing: 0.8,
  },
});
