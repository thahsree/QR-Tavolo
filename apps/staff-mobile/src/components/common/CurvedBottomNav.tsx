import React from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';

const ACTIVE_BLUE = '#2563EB';

export interface NavTabItem {
  key: string;
  label: string;
  iconType: 'home' | 'menu' | 'plus' | 'reports' | 'settings' | 'alerts' | 'grid' | 'orders';
  badge?: number;
  isCenter?: boolean;
}

interface CurvedBottomNavProps {
  tabs: NavTabItem[];
  activeKey: string;
  onTabPress: (key: string) => void;
}

export const CurvedBottomNav: React.FC<CurvedBottomNavProps> = ({
  tabs,
  activeKey,
  onTabPress,
}) => {
  const renderIcon = (type: NavTabItem['iconType'], isActive: boolean, isCenter: boolean) => {
    if (isCenter) {
      // Bold White Plus (+) for the elevated center Red Button
      return (
        <View style={styles.plusIconBox}>
          <View style={styles.plusBarV} />
          <View style={styles.plusBarH} />
        </View>
      );
    }

    const color = isActive ? ACTIVE_BLUE : '#4B5563';

    switch (type) {
      case 'home':
        return (
          <View style={styles.iconBox}>
            <View style={[styles.roofTriangle, { borderBottomColor: color }]} />
            <View style={[styles.houseBody, { borderColor: color }]}>
              <View style={[styles.door, { backgroundColor: color }]} />
            </View>
          </View>
        );

      case 'menu':
        return (
          <View style={[styles.menuBox, { borderColor: color }]}>
            <View style={[styles.menuLine, { backgroundColor: color }]} />
            <View style={[styles.menuLine, { backgroundColor: color }]} />
            <View style={[styles.menuLine, { backgroundColor: color }]} />
          </View>
        );

      case 'reports':
        return (
          <View style={styles.chartBox}>
            <View style={[styles.chartBar1, { backgroundColor: color }]} />
            <View style={[styles.chartBar2, { backgroundColor: color }]} />
            <View style={[styles.chartBar3, { backgroundColor: color }]} />
          </View>
        );

      case 'alerts':
        return (
          <View style={styles.iconBox}>
            <View style={[styles.roofTriangle, { borderBottomColor: color }]} />
            <View style={[styles.houseBody, { borderColor: color }]} />
          </View>
        );

      case 'grid':
        return (
          <View style={[styles.menuBox, { borderColor: color }]}>
            <View style={[styles.menuLine, { backgroundColor: color }]} />
            <View style={[styles.menuLine, { backgroundColor: color }]} />
          </View>
        );

      case 'orders':
        return (
          <View style={[styles.menuBox, { borderColor: color }]}>
            <View style={[styles.menuLine, { backgroundColor: color }]} />
            <View style={[styles.menuLine, { backgroundColor: color }]} />
            <View style={[styles.menuLine, { backgroundColor: color }]} />
          </View>
        );

      case 'settings':
      default:
        return (
          <View style={styles.settingsBox}>
            <View style={[styles.settingsLine, { backgroundColor: color }]} />
            <View style={[styles.settingsLine, { backgroundColor: color }]} />
            <View style={[styles.settingsLine, { backgroundColor: color }]} />
          </View>
        );
    }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.barContainer}>
        {tabs.map((tab) => {
          const isActive = activeKey === tab.key;
          const isCenter = !!tab.isCenter;

          if (isCenter) {
            // Elevated Tavolo Red (+) Floating Button matching brand & user screenshot
            return (
              <View key={tab.key} style={styles.centerContainer}>
                <TouchableOpacity
                  style={[
                    styles.centerButton,
                    isActive && styles.centerButtonActive,
                  ]}
                  onPress={() => onTabPress(tab.key)}
                  activeOpacity={0.85}
                >
                  {renderIcon('plus', isActive, true)}
                </TouchableOpacity>
              </View>
            );
          }

          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => onTabPress(tab.key)}
              activeOpacity={0.7}
            >
              <View style={styles.iconContainer}>
                {renderIcon(tab.iconType, isActive, false)}
                {tab.badge !== undefined && tab.badge > 0 && (
                  <View style={styles.badgePill}>
                    <Text style={styles.badgePillText}>{tab.badge}</Text>
                  </View>
                )}
              </View>

              <Text
                style={[
                  styles.tabLabel,
                  isActive && styles.tabLabelActive,
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>

              {/* Active Indicator Underline Dot */}
              {isActive && <View style={styles.activeDot} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: 'transparent',
  },
  barContainer: {
    backgroundColor: '#FFFFFF', // Clean White base
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 10,
    paddingBottom: Platform.OS === 'ios' ? 12 : 4,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    minHeight: 48,
  },
  iconContainer: {
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  tabLabel: {
    fontFamily: FONTS.bold,
    fontSize: 10,
    fontWeight: '700',
    color: '#6B7280',
    marginTop: 4,
    letterSpacing: 0.2,
  },
  tabLabelActive: {
    color: ACTIVE_BLUE,
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: ACTIVE_BLUE,
    marginTop: 2,
  },
  badgePill: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: ACTIVE_BLUE,
    borderRadius: 8,
    paddingHorizontal: 4,
    paddingVertical: 1,
    minWidth: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePillText: {
    fontFamily: FONTS.bold,
    fontSize: 8,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Elevated Circular Center (+) Button in Vibrant Royal Blue */
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 68,
    top: -18, // Protrudes upwards above the navbar curve
    zIndex: 20,
  },
  centerButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ACTIVE_BLUE, // Blue (+) button per user request
    borderWidth: 4,
    borderColor: '#FFFFFF', // White halo border separating from screen
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ACTIVE_BLUE,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 8,
  },
  centerButtonActive: {
    backgroundColor: '#1D4ED8',
  },
  plusIconBox: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBarV: {
    width: 3,
    height: 18,
    borderRadius: 1.5,
    backgroundColor: '#FFFFFF',
    position: 'absolute',
  },
  plusBarH: {
    width: 18,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#FFFFFF',
    position: 'absolute',
  },

  /* Clean Custom Geometric Vector Shapes */
  iconBox: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 20,
    height: 18,
  },
  roofTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  houseBody: {
    width: 14,
    height: 9,
    borderWidth: 1.5,
    borderTopWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  door: {
    width: 4,
    height: 4,
    borderTopLeftRadius: 1,
    borderTopRightRadius: 1,
  },

  menuBox: {
    width: 16,
    height: 16,
    borderWidth: 1.5,
    borderRadius: 2,
    padding: 2,
    justifyContent: 'space-around',
  },
  menuLine: {
    width: '100%',
    height: 1.5,
    borderRadius: 1,
  },

  chartBox: {
    width: 18,
    height: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2.5,
  },
  chartBar1: {
    width: 3.5,
    height: 6,
    borderRadius: 1,
  },
  chartBar2: {
    width: 3.5,
    height: 14,
    borderRadius: 1,
  },
  chartBar3: {
    width: 3.5,
    height: 10,
    borderRadius: 1,
  },

  settingsBox: {
    width: 16,
    height: 14,
    justifyContent: 'space-between',
  },
  settingsLine: {
    width: '100%',
    height: 1.8,
    borderRadius: 1,
  },
});
