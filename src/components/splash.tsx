import React, {useEffect, useMemo, useRef, useState} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet, View} from 'react-native';
import {DARK, FONTS} from '../theme';

const BOX = 96; // dp — matches the native launch mark
const U = BOX / 108; // dp per icon unit
const SCREEN_W = 23.6 * U;
const SCREEN_H = 51.6 * U;
const DASH_W = 11 * U;
const DASH_H = 3.2 * U;

const PHONE_W = 28 * U;
const PHONE_H = 56 * U;
const PHONE_R = 8.5 * U;
const STROKE = 2.2 * U;
const BLOOM_STEP = 1.6;
const BLOOM_LAYERS = Array.from({length: 14}, (_, i) => 14 - i); // outermost first
const GREEN = DARK.tick;
const LIGHT = '#F1EFE8'; // lit screen, warm; mirrored in res/drawable/splash_screen.xml

/** Total run time; the splash holds this long even if the app is ready sooner. */
export const SPLASH_MS = 2500;

const outQuint = Easing.bezier(0.22, 1, 0.36, 1);
const inCubic = Easing.bezier(0.55, 0, 0.9, 0.4);
const inOut = Easing.bezier(0.45, 0, 0.55, 1);
const linear = (x: number) => x;

type Key = [number, number]; // [ms, value]

/**
 * One native-driven clock, many curves. Every value is an interpolation of a
 * single timeline, so nothing waits on the JS thread and no step can skip.
 */
function curve(t: Animated.Value, keys: Key[], easing: (x: number) => number = linear) {
  const inputRange: number[] = [];
  const outputRange: number[] = [];
  keys.forEach(([ms, v], i) => {
    if (i > 0) {
      const [pms, pv] = keys[i - 1];
      for (let s = 1; s < 8; s++) {
        const f = s / 8;
        inputRange.push((pms + (ms - pms) * f) / SPLASH_MS);
        outputRange.push(pv + (v - pv) * easing(f));
      }
    }
    inputRange.push(ms / SPLASH_MS);
    outputRange.push(v);
  });
  return t.interpolate({inputRange, outputRange, extrapolate: 'clamp'});
}

/**
 * Launch sequence. The native frame is the dark outline; then the screen
 * lights up and spills light, powers off like a CRT into a single line,
 * the line shrinks to the green neon dash, and the wordmark arrives.
 */
export function SplashMark({onDone}: {onDone: () => void}) {
  const t = useRef(new Animated.Value(0)).current;
  const [reduced, setReduced] = useState<boolean | null>(null);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduced)
      .catch(() => setReduced(false));
  }, []);

  useEffect(() => {
    if (reduced === null) {
      return;
    }
    const run = Animated.timing(t, {
      toValue: 1,
      duration: SPLASH_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    run.start();
    const id = setTimeout(onDone, SPLASH_MS);
    return () => {
      run.stop();
      clearTimeout(id);
    };
  }, [reduced, onDone, t]);

  // The native launch frame is already the lit phone, so nothing flickers.
  // Reduced motion keeps every fade but drops all scaling and travel.
  // 0-700ms      hold, glowing
  // 700-1120ms   power-off: screen -> line
  // 1120-1380ms  line -> neon dash, turns green
  // 1380-2100ms  halo settles, wordmark arrives
  const still = reduced === true;
  const flat = (v: number) => curve(t, [[0, v], [1, v]]);
  const light = useMemo(() => curve(t, [[0, 1], [1160, 1], [1420, 0]]), [t]);
  const bloom = useMemo(() => curve(t, [[0, 1], [700, 1], [1220, 0]], inOut), [t]);
  const collapse = useMemo(
    () => (still ? flat(1) : curve(t, [[0, 1], [700, 1], [1120, 0.045]], inCubic)),
    [t, still],
  );
  const narrow = useMemo(
    () => (still ? flat(1) : curve(t, [[0, 1], [1120, 1], [1380, DASH_W / SCREEN_W]], outQuint)),
    [t, still],
  );
  const dash = useMemo(() => curve(t, [[0, 0], [1120, 0], [1380, 1]]), [t]);
  const halo = useMemo(
    () => curve(t, [[0, 0], [1380, 0], [1640, 1], [2060, 0.6]], inOut),
    [t],
  );
  const word = useMemo(() => curve(t, [[0, 0], [1560, 0], [2100, 1]], outQuint), [t]);
  const wordY = useMemo(
    () => (still ? flat(0) : curve(t, [[0, 8], [1560, 8], [2100, 0]], outQuint)),
    [t, still],
  );
  const haloScale = useMemo(
    () => (still ? flat(1) : curve(t, [[0, 0.8], [1380, 0.8], [1640, 1.25], [2060, 1.0]], inOut)),
    [t, still],
  );
  return (
    <View style={styles.root}>
      <View style={styles.box} accessibilityLabel="Phone Off" accessible>
        {/* light spilling out of the phone: stacked shapes, same as the native frame */}
        <Animated.View style={[styles.center, {opacity: bloom}]}>
          {BLOOM_LAYERS.map(i => (
            <View
              key={i}
              style={[
                styles.bloomLayer,
                {
                  width: PHONE_W + 2 * i * BLOOM_STEP,
                  height: PHONE_H + 2 * i * BLOOM_STEP,
                  borderRadius: PHONE_R + i * BLOOM_STEP,
                },
              ]}
            />
          ))}
        </Animated.View>
        {/* the lit screen, collapsing to a line */}
        <Animated.View
          style={[
            styles.screen,
            {
              opacity: light,
              transform: [{scaleX: narrow}, {scaleY: collapse}],
            },
          ]}
        />
        {/* green halo + neon dash */}
        <Animated.Image
          source={require('../../assets/img/glow_green.png')}
          fadeDuration={0}
          style={[styles.fill, {opacity: halo, transform: [{scale: haloScale}]}]}
        />
        <Animated.View style={[styles.dash, {opacity: dash}]} />
        <View style={styles.ring} />
      </View>
      <Animated.Text
        style={[
          styles.word,
          {
            opacity: word,
            transform: [
              {translateY: wordY},
            ],
          },
        ]}>
        PHONE OFF
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: DARK.bg},
  box: {
    position: 'absolute',
    width: BOX,
    height: BOX,
    top: '50%',
    left: '50%',
    marginTop: -BOX / 2,
    marginLeft: -BOX / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {position: 'absolute', width: BOX, height: BOX},
  center: {
    position: 'absolute',
    width: BOX,
    height: BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bloomLayer: {position: 'absolute', backgroundColor: 'rgba(237,233,222,0.051)'},
  ring: {
    position: 'absolute',
    width: PHONE_W,
    height: PHONE_H,
    borderRadius: PHONE_R,
    borderWidth: STROKE,
    borderColor: DARK.ink,
  },
  screen: {
    position: 'absolute',
    width: SCREEN_W,
    height: SCREEN_H,
    borderRadius: 6.3 * U,
    backgroundColor: LIGHT,
  },
  dash: {
    position: 'absolute',
    width: DASH_W,
    height: DASH_H,
    borderRadius: DASH_H / 2,
    backgroundColor: GREEN,
  },
  word: {
    position: 'absolute',
    top: '50%',
    marginTop: BOX / 2 + 28,
    alignSelf: 'center',
    fontFamily: FONTS.mono,
    fontSize: 13,
    letterSpacing: 7,
    fontWeight: '700',
    color: DARK.ink,
  },
});
