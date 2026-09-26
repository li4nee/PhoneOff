import React, {useEffect, useRef} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet, View} from 'react-native';
import {DARK} from '../theme';

const BOX = 96;
const U = BOX / 108;
const PHONE_W = 28 * U;
const PHONE_H = 56 * U;
const PHONE_R = 8.5 * U;
const STROKE = 2.2 * U;
const SCREEN_W = 23.6 * U;
const SCREEN_H = 51.6 * U;
const STEP = 1.6;
const LAYERS = Array.from({length: 14}, (_, i) => 14 - i);

/**
 * The launch mark, lit. The splash ends with the phone powering off; this is
 * the same phone coming back on when a session completes, closing the loop.
 * Drawn on the dark palette: it is only shown on the dark finale.
 */
export function LitPhone({size = 96}: {size?: number}) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduced => {
        if (!alive) {
          return;
        }
        if (reduced) {
          t.setValue(1);
          return;
        }
        Animated.timing(t, {
          toValue: 1,
          duration: 1100,
          delay: 250,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }).start();
      });
    return () => {
      alive = false;
    };
  }, [t]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Phone screen on"
      style={{width: size, height: size, transform: [{scale: size / BOX}]}}>
      <Animated.View style={[styles.center, {opacity: t}]}>
        {LAYERS.map(i => (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: PHONE_W + 2 * i * STEP,
              height: PHONE_H + 2 * i * STEP,
              borderRadius: PHONE_R + i * STEP,
              backgroundColor: 'rgba(237,233,222,0.051)',
            }}
          />
        ))}
        <View style={styles.screen} />
      </Animated.View>
      <View style={styles.center}>
        <View style={styles.ring} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    width: BOX,
    height: BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screen: {
    position: 'absolute',
    width: SCREEN_W,
    height: SCREEN_H,
    borderRadius: 6.3 * U,
    backgroundColor: '#F1EFE8',
  },
  ring: {
    width: PHONE_W,
    height: PHONE_H,
    borderRadius: PHONE_R,
    borderWidth: STROKE,
    borderColor: DARK.ink,
  },
});
