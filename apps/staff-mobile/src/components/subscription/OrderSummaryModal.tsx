import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { FONTS } from '../../theme/typography';
import {
  BILLING_REGION_LIST,
  BILLING_REGION_PROFILES,
  BillingCycle,
  BillingRegionCode,
  SubscriptionPaymentMethodId,
  SubscriptionPlanDefinition,
  computeSubscriptionOrderBreakdown,
  formatMoney,
  getPlanMonthlyPrice,
  resolveRegionFromCurrency,
} from '../../utils/billingLocale';

const PRIMARY_BLUE = '#2563EB';
const WEB_INPUT_NO_OUTLINE =
  Platform.OS === 'web' ? ({ outlineStyle: 'none', outlineWidth: 0 } as any) : {};

export interface SubscriptionCheckoutResult {
  plan: SubscriptionPlanDefinition;
  billingCycle: BillingCycle;
  regionCode: BillingRegionCode;
  currency: string;
  locale: string;
  paymentMethod: SubscriptionPaymentMethodId;
  taxId?: string;
  formattedRecurringPrice: string;
  formattedTotalPaid: string;
  invoiceRef: string;
}

interface OrderSummaryModalProps {
  visible: boolean;
  plan: SubscriptionPlanDefinition | null;
  currentPlanName: string;
  restaurantName: string;
  outletLocation: string;
  ownerPhone: string;
  defaultCurrency?: string;
  onBack: () => void;
  onClose: () => void;
  onConfirmPayment: (result: SubscriptionCheckoutResult) => void;
}

export const OrderSummaryModal: React.FC<OrderSummaryModalProps> = ({
  visible,
  plan,
  currentPlanName,
  restaurantName,
  outletLocation,
  ownerPhone,
  defaultCurrency = 'INR',
  onBack,
  onClose,
  onConfirmPayment,
}) => {
  const initialRegion = resolveRegionFromCurrency(defaultCurrency);

  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');
  const [regionCode, setRegionCode] = useState<BillingRegionCode>(initialRegion);
  const [isRegionPickerOpen, setIsRegionPickerOpen] = useState(false);
  const [taxId, setTaxId] = useState('');
  const [taxIdError, setTaxIdError] = useState<string | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<SubscriptionPaymentMethodId>(
      BILLING_REGION_PROFILES[initialRegion].paymentMethods[0].id
    );
  const [isProcessing, setIsProcessing] = useState(false);

  // Reset checkout selections smoothly whenever a plan is opened
  useEffect(() => {
    if (!visible) return;
    const defaultRegion = resolveRegionFromCurrency(defaultCurrency);
    setRegionCode(defaultRegion);
    setBillingCycle('MONTHLY');
    setIsRegionPickerOpen(false);
    setTaxId('');
    setTaxIdError(null);
    setSelectedPaymentMethod(BILLING_REGION_PROFILES[defaultRegion].paymentMethods[0].id);
    setIsProcessing(false);
  }, [visible, plan?.id, defaultCurrency]);

  const regionProfile = BILLING_REGION_PROFILES[regionCode];

  // Keep payment method valid whenever region switches
  useEffect(() => {
    const validMethodIds = regionProfile.paymentMethods.map((m) => m.id);
    if (!validMethodIds.includes(selectedPaymentMethod)) {
      setSelectedPaymentMethod(regionProfile.paymentMethods[0].id);
    }
  }, [regionProfile, selectedPaymentMethod]);

  const breakdown = useMemo(() => {
    if (!plan) return null;
    return computeSubscriptionOrderBreakdown(plan, billingCycle, regionCode);
  }, [plan, billingCycle, regionCode]);

  if (!plan || !breakdown) return null;

  const monthlyPriceFormatted = formatMoney(
    getPlanMonthlyPrice(plan, regionCode),
    breakdown.currency,
    breakdown.locale,
    0
  );
  const totalPaidFormatted = formatMoney(
    breakdown.grandTotal,
    breakdown.currency,
    breakdown.locale
  );

  const handleConfirm = () => {
    if (isProcessing) return;

    const cleanTaxId = taxId.trim().toUpperCase();
    if (cleanTaxId && regionProfile.taxIdPattern && !regionProfile.taxIdPattern.test(cleanTaxId)) {
      setTaxIdError(regionProfile.taxIdErrorText || 'Invalid tax ID format.');
      return;
    }

    setTaxIdError(null);
    setIsProcessing(true);

    const invoiceRef = `INV-SUB-${String(Date.now()).slice(-6)}`;
    const recurringLabel =
      billingCycle === 'ANNUAL'
        ? `${formatMoney(breakdown.subtotal, breakdown.currency, breakdown.locale, 0)} / yr`
        : `${monthlyPriceFormatted} / mo`;

    onConfirmPayment({
      plan,
      billingCycle,
      regionCode,
      currency: breakdown.currency,
      locale: breakdown.locale,
      paymentMethod: selectedPaymentMethod,
      taxId: cleanTaxId || undefined,
      formattedRecurringPrice: recurringLabel,
      formattedTotalPaid: totalPaidFormatted,
      invoiceRef,
    });
    setIsProcessing(false);
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.pageContainer}>
          {/* Top Checkout Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={onBack}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <View style={styles.backChevron} />
            </TouchableOpacity>

            <View style={styles.headerCenter}>
              <Text style={styles.headerTitle}>Order Summary</Text>
              <Text style={styles.headerSub}>
                Review plan, taxes &amp; payment • Switching from {currentPlanName}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollBody}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. Selected Plan & Billing Cycle */}
            <View style={styles.card}>
              <View style={styles.planTopRow}>
                <View style={{ flex: 1 }}>
                  <View style={styles.planBadgeRow}>
                    <View style={styles.planBadge}>
                      <Text style={styles.planBadgeText}>
                        {plan.id === 'enterprise' ? 'RECOMMENDED TIER' : 'SELECTED PLAN'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.planName}>{plan.name}</Text>
                  <Text style={styles.planCapacity}>{plan.capacityLimit}</Text>
                </View>

                <View style={styles.planRateRight}>
                  <Text style={styles.planRateAmount}>{monthlyPriceFormatted}</Text>
                  <Text style={styles.planRateUnit}>per month + tax</Text>
                </View>
              </View>

              {/* Billing Cycle Toggle */}
              <Text style={styles.subsectionLabel}>BILLING CYCLE</Text>
              <View style={styles.cycleGrid}>
                <TouchableOpacity
                  style={[
                    styles.cycleCard,
                    billingCycle === 'MONTHLY' && styles.cycleCardActive,
                  ]}
                  onPress={() => setBillingCycle('MONTHLY')}
                  activeOpacity={0.8}
                >
                  <View style={styles.cycleCardTop}>
                    <Text
                      style={[
                        styles.cycleTitle,
                        billingCycle === 'MONTHLY' && styles.cycleTitleActive,
                      ]}
                    >
                      Monthly
                    </Text>
                    <View
                      style={[
                        styles.radioOuter,
                        billingCycle === 'MONTHLY' && styles.radioOuterActive,
                      ]}
                    >
                      {billingCycle === 'MONTHLY' && <View style={styles.radioInner} />}
                    </View>
                  </View>
                  <Text style={styles.cyclePrice}>{monthlyPriceFormatted}/mo</Text>
                  <Text style={styles.cycleHint}>Billed monthly</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.cycleCard,
                    billingCycle === 'ANNUAL' && styles.cycleCardActive,
                  ]}
                  onPress={() => setBillingCycle('ANNUAL')}
                  activeOpacity={0.8}
                >
                  <View style={styles.cycleCardTop}>
                    <View style={styles.cycleTitleWithBadge}>
                      <Text
                        style={[
                          styles.cycleTitle,
                          billingCycle === 'ANNUAL' && styles.cycleTitleActive,
                        ]}
                      >
                        Annual
                      </Text>
                      <View style={styles.saveBadge}>
                        <Text style={styles.saveBadgeText}>SAVE 17%</Text>
                      </View>
                    </View>
                    <View
                      style={[
                        styles.radioOuter,
                        billingCycle === 'ANNUAL' && styles.radioOuterActive,
                      ]}
                    >
                      {billingCycle === 'ANNUAL' && <View style={styles.radioInner} />}
                    </View>
                  </View>
                  <Text style={styles.cyclePrice}>
                    {formatMoney(
                      getPlanMonthlyPrice(plan, regionCode) * 10,
                      breakdown.currency,
                      breakdown.locale,
                      0
                    )}
                    /yr
                  </Text>
                  <Text style={styles.cycleHintGreen}>2 months free</Text>
                </TouchableOpacity>
              </View>

              {/* Included Highlights */}
              <View style={styles.highlightsBox}>
                {plan.features.slice(0, 3).map((feat) => (
                  <Text key={feat} style={styles.highlightItem}>
                    ✓ {feat}
                  </Text>
                ))}
              </View>
            </View>

            {/* 2. Billing Account, Country/Currency & Tax ID */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>BILLING &amp; TAX DETAILS</Text>

              <View style={styles.accountRow}>
                <Text style={styles.accountLabel}>Billed To</Text>
                <View style={styles.accountValueCol}>
                  <Text style={styles.accountPrimary}>{restaurantName}</Text>
                  <Text style={styles.accountSecondary}>
                    {outletLocation} • {ownerPhone}
                  </Text>
                </View>
              </View>

              {/* Country / Currency Selector (India default, International-ready) */}
              <View style={styles.regionFieldBlock}>
                <Text style={styles.fieldLabel}>BILLING REGION &amp; CURRENCY</Text>
                <TouchableOpacity
                  style={styles.regionSelectBtn}
                  onPress={() => setIsRegionPickerOpen((prev) => !prev)}
                  activeOpacity={0.8}
                >
                  <View>
                    <Text style={styles.regionSelectTitle}>
                      {regionProfile.countryName} ({regionProfile.currency})
                    </Text>
                    <Text style={styles.regionSelectSub}>
                      {regionProfile.taxTitle} • {regionProfile.taxCodeNote}
                    </Text>
                  </View>
                  <Text style={styles.regionChevron}>{isRegionPickerOpen ? '▴' : '▾'}</Text>
                </TouchableOpacity>

                {isRegionPickerOpen && (
                  <View style={styles.regionDropdown}>
                    {BILLING_REGION_LIST.map((region) => {
                      const isSelected = region.regionCode === regionCode;
                      return (
                        <TouchableOpacity
                          key={region.regionCode}
                          style={[
                            styles.regionOptionRow,
                            isSelected && styles.regionOptionRowActive,
                          ]}
                          onPress={() => {
                            setRegionCode(region.regionCode);
                            setTaxIdError(null);
                            setIsRegionPickerOpen(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <View>
                            <Text
                              style={[
                                styles.regionOptionTitle,
                                isSelected && styles.regionOptionTitleActive,
                              ]}
                            >
                              {region.countryName} ({region.currency})
                            </Text>
                            <Text style={styles.regionOptionSub}>{region.taxTitle}</Text>
                          </View>
                          {isSelected && <Text style={styles.regionCheck}>✓</Text>}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Optional Tax ID / GSTIN Input */}
              <View style={styles.taxInputBlock}>
                <Text style={styles.fieldLabel}>{regionProfile.taxIdLabel.toUpperCase()}</Text>
                <TextInput
                  style={[styles.textInput, taxIdError ? styles.textInputError : null]}
                  placeholder={regionProfile.taxIdPlaceholder}
                  placeholderTextColor="#9CA3AF"
                  value={taxId}
                  onChangeText={(val) => {
                    setTaxId(val.toUpperCase());
                    if (taxIdError) setTaxIdError(null);
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
                {taxIdError ? (
                  <Text style={styles.errorText}>{taxIdError}</Text>
                ) : (
                  <Text style={styles.helperText}>{regionProfile.taxIdHelper}</Text>
                )}
              </View>
            </View>

            {/* 3. Itemized Order Summary / Price Breakdown */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>PRICE BREAKDOWN</Text>

              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>
                  {plan.name} ({billingCycle === 'ANNUAL' ? '12 Months' : 'Monthly'})
                </Text>
                <Text style={styles.summaryVal}>
                  {formatMoney(
                    breakdown.listTotalBeforeCycleDiscount,
                    breakdown.currency,
                    breakdown.locale
                  )}
                </Text>
              </View>

              {breakdown.annualSavings > 0 && (
                <View style={styles.summaryRow}>
                  <Text style={styles.savingsKey}>Annual Plan Savings (2 Months Free)</Text>
                  <Text style={styles.savingsVal}>
                    -{formatMoney(breakdown.annualSavings, breakdown.currency, breakdown.locale)}
                  </Text>
                </View>
              )}

              <View style={styles.summaryRow}>
                <Text style={styles.summaryKey}>Subtotal (Before Tax)</Text>
                <Text style={styles.summaryVal}>
                  {formatMoney(breakdown.subtotal, breakdown.currency, breakdown.locale)}
                </Text>
              </View>

              {breakdown.taxLines.map((taxLine) => (
                <View key={taxLine.label} style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>{taxLine.label}</Text>
                  <Text style={styles.summaryVal}>
                    {formatMoney(taxLine.amount, breakdown.currency, breakdown.locale)}
                  </Text>
                </View>
              ))}

              <View style={styles.summaryDivider} />

              <View style={styles.totalRow}>
                <View>
                  <Text style={styles.totalLabel}>Total Payable Today</Text>
                  <Text style={styles.totalSubLabel}>
                    {billingCycle === 'ANNUAL'
                      ? `Effective ${formatMoney(breakdown.effectiveMonthlyRate, breakdown.currency, breakdown.locale)}/mo incl. taxes`
                      : `Renews monthly at ${totalPaidFormatted} incl. taxes`}
                  </Text>
                </View>
                <Text style={styles.totalValue}>{totalPaidFormatted}</Text>
              </View>
            </View>

            {/* 4. Localized Payment Method */}
            <View style={styles.card}>
              <Text style={styles.cardHeading}>PAYMENT METHOD</Text>

              <View style={styles.paymentList}>
                {regionProfile.paymentMethods.map((method) => {
                  const isSelected = selectedPaymentMethod === method.id;
                  return (
                    <TouchableOpacity
                      key={method.id}
                      style={[
                        styles.paymentOptionCard,
                        isSelected && styles.paymentOptionCardActive,
                      ]}
                      onPress={() => setSelectedPaymentMethod(method.id)}
                      activeOpacity={0.8}
                    >
                      <View style={styles.paymentLeft}>
                        <View
                          style={[
                            styles.radioOuter,
                            isSelected && styles.radioOuterActive,
                          ]}
                        >
                          {isSelected && <View style={styles.radioInner} />}
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.paymentTitleRow}>
                            <Text
                              style={[
                                styles.paymentTitle,
                                isSelected && styles.paymentTitleActive,
                              ]}
                            >
                              {method.title}
                            </Text>
                            {method.badge && (
                              <View style={styles.methodBadge}>
                                <Text style={styles.methodBadgeText}>{method.badge}</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.paymentSubtitle}>{method.subtitle}</Text>
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.securityNote}>
                🔒 Encrypted billing • Invoice generated immediately upon confirmation. Cancel anytime from Settings.
              </Text>
            </View>
          </ScrollView>

          {/* Sticky Bottom Checkout CTA */}
          <View style={styles.bottomBar}>
            <View style={styles.bottomTotalCol}>
              <Text style={styles.bottomTotalLabel}>TOTAL DUE ({breakdown.currency})</Text>
              <Text style={styles.bottomTotalAmount}>{totalPaidFormatted}</Text>
            </View>

            <TouchableOpacity
              style={[styles.payBtn, isProcessing && styles.payBtnDisabled]}
              onPress={handleConfirm}
              disabled={isProcessing}
              activeOpacity={0.85}
            >
              <Text style={styles.payBtnText}>
                {isProcessing ? 'Processing...' : `Confirm & Pay ${totalPaidFormatted} →`}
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
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    justifyContent: 'flex-end',
  },
  pageContainer: {
    backgroundColor: '#F9FAFB',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    height: '92%',
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
    overflow: 'hidden',
  },
  header: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: 12,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    width: 9,
    height: 9,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: '#111827',
    transform: [{ rotate: '45deg' }],
    marginLeft: 3,
  },
  headerCenter: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FONTS.bold,
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  headerSub: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: '#6B7280',
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
  },
  closeBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
  },
  cardHeading: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#4B5563',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  planTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  planBadgeRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  planBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
  },
  planBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: PRIMARY_BLUE,
    letterSpacing: 0.5,
  },
  planName: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  planCapacity: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  planRateRight: {
    alignItems: 'flex-end',
  },
  planRateAmount: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  planRateUnit: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: '#6B7280',
  },
  subsectionLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.5,
    marginTop: 14,
    marginBottom: 8,
  },
  cycleGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  cycleCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    padding: 10,
    backgroundColor: '#FFFFFF',
  },
  cycleCardActive: {
    borderColor: PRIMARY_BLUE,
    borderWidth: 1.5,
    backgroundColor: '#F8FAFC',
  },
  cycleCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cycleTitleWithBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cycleTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#374151',
  },
  cycleTitleActive: {
    color: '#111827',
  },
  saveBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  saveBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 8.5,
    fontWeight: '700',
    color: '#059669',
  },
  cyclePrice: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  cycleHint: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: '#6B7280',
    marginTop: 1,
  },
  cycleHintGreen: {
    fontFamily: FONTS.bold,
    fontSize: 10.5,
    fontWeight: '600',
    color: '#059669',
    marginTop: 1,
  },
  highlightsBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    gap: 4,
  },
  highlightItem: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
    color: '#4B5563',
  },
  accountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  accountLabel: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
  },
  accountValueCol: {
    alignItems: 'flex-end',
    flex: 1,
    marginLeft: 12,
  },
  accountPrimary: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  accountSecondary: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  regionFieldBlock: {
    marginTop: 12,
  },
  fieldLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  regionSelectBtn: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  regionSelectTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  regionSelectSub: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  regionChevron: {
    fontSize: 13,
    color: '#6B7280',
    fontWeight: '700',
  },
  regionDropdown: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  regionOptionRow: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  regionOptionRowActive: {
    backgroundColor: '#EFF6FF',
  },
  regionOptionTitle: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#111827',
  },
  regionOptionTitleActive: {
    color: PRIMARY_BLUE,
    fontWeight: '700',
  },
  regionOptionSub: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: '#6B7280',
  },
  regionCheck: {
    fontSize: 14,
    fontWeight: '700',
    color: PRIMARY_BLUE,
  },
  taxInputBlock: {
    marginTop: 12,
  },
  textInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 40,
    fontFamily: FONTS.regular,
    fontSize: 13,
    color: '#111827',
    backgroundColor: '#FFFFFF',
    ...WEB_INPUT_NO_OUTLINE,
  },
  textInputError: {
    borderColor: '#DC2626',
  },
  helperText: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: '#6B7280',
    marginTop: 4,
  },
  errorText: {
    fontFamily: FONTS.bold,
    fontSize: 11,
    color: '#DC2626',
    marginTop: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  summaryKey: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#4B5563',
    flex: 1,
    paddingRight: 8,
  },
  summaryVal: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#111827',
  },
  savingsKey: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    color: '#059669',
    flex: 1,
  },
  savingsVal: {
    fontFamily: FONTS.bold,
    fontSize: 12.5,
    fontWeight: '700',
    color: '#059669',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 10,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  totalSubLabel: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: '#6B7280',
    marginTop: 1,
  },
  totalValue: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  paymentList: {
    gap: 8,
  },
  paymentOptionCard: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    padding: 11,
    backgroundColor: '#FFFFFF',
  },
  paymentOptionCardActive: {
    borderColor: PRIMARY_BLUE,
    borderWidth: 1.5,
    backgroundColor: '#F8FAFC',
  },
  paymentLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: PRIMARY_BLUE,
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: PRIMARY_BLUE,
  },
  paymentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  paymentTitle: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
  paymentTitleActive: {
    color: '#111827',
    fontWeight: '700',
  },
  methodBadge: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  methodBadgeText: {
    fontFamily: FONTS.bold,
    fontSize: 8.5,
    fontWeight: '700',
    color: PRIMARY_BLUE,
  },
  paymentSubtitle: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  securityNote: {
    fontFamily: FONTS.regular,
    fontSize: 10.5,
    color: '#6B7280',
    marginTop: 10,
    lineHeight: 15,
  },
  bottomBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  bottomTotalCol: {
    minWidth: 110,
  },
  bottomTotalLabel: {
    fontFamily: FONTS.bold,
    fontSize: 9.5,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.4,
  },
  bottomTotalAmount: {
    fontFamily: FONTS.bold,
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  payBtn: {
    flex: 1,
    backgroundColor: PRIMARY_BLUE,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnDisabled: {
    opacity: 0.65,
  },
  payBtnText: {
    fontFamily: FONTS.bold,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
