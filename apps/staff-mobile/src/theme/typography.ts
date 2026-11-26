import { Platform } from 'react-native';

export const FONTS = {
  regular: Platform.select({
    ios: 'Roboto-Regular',
    android: 'Roboto',
    web: 'Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    default: 'Roboto',
  }),
  medium: Platform.select({
    ios: 'Roboto-Medium',
    android: 'Roboto-Medium',
    web: 'Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    default: 'Roboto',
  }),
  bold: Platform.select({
    ios: 'Roboto-Bold',
    android: 'Roboto-Bold',
    web: 'Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    default: 'Roboto',
  }),
};

export const TYPOGRAPHY = {
  h1: {
    fontFamily: FONTS.bold,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    color: '#111827',
  },
  h2: {
    fontFamily: FONTS.bold,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700' as const,
    color: '#111827',
  },
  h3: {
    fontFamily: FONTS.bold,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700' as const,
    color: '#111827',
  },
  subtitle: {
    fontFamily: FONTS.regular,
    fontSize: 13,
    lineHeight: 18,
    color: '#6B7280',
  },
  body: {
    fontFamily: FONTS.regular,
    fontSize: 14,
    lineHeight: 20,
    color: '#374151',
  },
  bodySmall: {
    fontFamily: FONTS.regular,
    fontSize: 12,
    lineHeight: 16,
    color: '#4B5563',
  },
  caption: {
    fontFamily: FONTS.regular,
    fontSize: 11,
    lineHeight: 14,
    color: '#6B7280',
    letterSpacing: 0.3,
  },
  button: {
    fontFamily: FONTS.bold,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700' as const,
    letterSpacing: 0.5,
  },
  badge: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700' as const,
    letterSpacing: 0.8,
  },
};
