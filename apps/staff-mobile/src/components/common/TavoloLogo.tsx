import React from 'react';
import { StyleSheet, Text, View, Image } from 'react-native';
import { FONTS } from '../../theme/typography';
import { COLORS } from '../../theme/colors';

interface TavoloLogoProps {
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const TavoloLogo: React.FC<TavoloLogoProps> = ({
  showTagline = false,
  size = 'md',
}) => {
  return (
    <View style={styles.container}>
      {/* Official Tavolo Logo Asset */}
      <Image
        source={require('../../../assets/tavolo-logo.png')}
        style={[
          styles.logoImage,
          size === 'lg' ? styles.logoLg : size === 'sm' ? styles.logoSm : styles.logoMd,
        ]}
        resizeMode="contain"
      />

      {showTagline && (
        <Text style={styles.taglineText}>SCAN • ORDER • ENJOY</Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 220,
    height: 60,
  },
  logoSm: {
    width: 160,
    height: 44,
  },
  logoMd: {
    width: 220,
    height: 60,
  },
  logoLg: {
    width: 260,
    height: 72,
  },
  taglineText: {
    fontFamily: FONTS.bold,
    fontSize: 9,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 2.2,
    marginTop: 6,
    textTransform: 'uppercase',
  },
});
