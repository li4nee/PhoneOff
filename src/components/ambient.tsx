import React, {useEffect, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, StyleSheet, View} from 'react-native';
import {useTheme} from '../theme';

export type AmbientTone = 'idle' | 'focus' | 'break' | 'done';

const TONE_LEVEL: Record<AmbientTone, number> = {
  idle: 0.7,
  focus: 1,
  break: 0.45,
  done: 1.15,
};

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(v => {
        if (alive) {
          setReduced(v);
        }
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduced;
}

/**
 * The TimeDrift atmosphere: layered phosphor aura + cool fill + settling
 * shade behind every screen. Intensity follows the session phase; a slow
 * breath keeps the craving moment watchable. Still and calm when the OS
 * asks for reduced motion.
 */
export function Ambient({
  tone = 'idle',
  breathe = false,
}: {
  tone?: AmbientTone;
  breathe?: boolean;
}) {
  const {c, dark} = useTheme();
  const reduced = useReducedMotion();
  const breath = useRef(new Animated.Value(0)).current;
  const level = TONE_LEVEL[tone];

  useEffect(() => {
    if (!breathe || reduced) {
      breath.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration: 4200,
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration: 4200,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breathe, reduced, breath]);

  const auraOpacity = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [0.72 * level, 1 * level],
  });

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}>
      {/* Phosphor glow bleeding in from the top edge. Stacked discs of
          falling size fake a radial falloff, so there is no visible rim. */}
      <Animated.View
        style={[
          styles.glow,
          {opacity: breathe && !reduced ? auraOpacity : 0.85 * level},
        ]}>
        {GLOW_LAYERS.map(size => (
          <View
            key={size}
            style={[
              styles.disc,
              {
                width: size,
                height: size,
                borderRadius: size / 2,
                backgroundColor: c.aura,
                opacity: dark ? 0.017 : 0.014,
              },
            ]}
          />
        ))}
      </Animated.View>
      {/* Cool fill rising from the bottom edge — idle screens only,
          so the session stays pure black. */}
      {tone === 'idle' && (
        <View style={[styles.fill, {backgroundColor: c.auraCool}]} />
      )}
      {/* Settling shade so content always sits on readable ground. */}
      <View style={[styles.shade, {backgroundColor: c.shade}]} />
    </View>
  );
}

const GLOW_LAYERS = Array.from({length: 22}, (_, i) => 600 - i * 26);

const styles = StyleSheet.create({
  glow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 0,
    alignItems: 'center',
  },
  disc: {position: 'absolute', top: -300},
  fill: {
    position: 'absolute',
    left: -120,
    right: -120,
    bottom: -180,
    height: 420,
    borderRadius: 210,
    opacity: 0.9,
  },
  shade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 180,
    opacity: 0.55,
  },
});
