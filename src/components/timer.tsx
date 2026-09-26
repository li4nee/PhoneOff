import React, {useEffect, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import {FONTS, useTheme} from '../theme';
import {getAppIcon} from '../native';

/** Huge editorial countdown. Single line, shrinks to fit H:MM:SS. */
export function BigTimer({
  seconds,
  size = 118,
}: {
  seconds: number;
  size?: number;
}) {
  const {c, dark} = useTheme();
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const text = h > 0 ? `${h}:${mm}:${String(s).padStart(2, '0')}` : `${mm}:${String(s).padStart(2, '0')}`;
  return (
    <Text
      accessibilityRole="timer"
      accessibilityLabel={`${h > 0 ? `${h} hours ` : ''}${m} minutes ${s} seconds remaining`}
      numberOfLines={1}
      adjustsFontSizeToFit
      maxFontSizeMultiplier={1.25}
      style={[
        styles.timer,
        {color: c.ink, fontSize: size, lineHeight: size * 1.04},
        dark
          ? {
              textShadowColor: 'rgba(0,0,0,0.55)',
              textShadowOffset: {width: 0, height: 2},
              textShadowRadius: 14,
            }
          : null,
      ]}>
      {text}
    </Text>
  );
}

/** 2px timeline with a phosphor glow on the fill. Width-only updates. */
export function ThinProgress({fraction}: {fraction: number}) {
  const {c} = useTheme();
  const pct = Math.min(1, Math.max(0, fraction));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{min: 0, max: 100, now: Math.round(pct * 100)}}
      style={[styles.track, {backgroundColor: c.faint}]}>
      <View
        style={[styles.fill, {backgroundColor: c.tick, width: `${pct * 100}%`}]}
      />
    </View>
  );
}

/** Lazily-loaded launcher icon with a calm placeholder. */
export function AppIcon({
  packageName,
  label,
  size = 42,
}: {
  packageName: string;
  label: string;
  size?: number;
}) {
  const {c} = useTheme();
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getAppIcon(packageName).then(u => {
      if (alive) {
        setUri(u);
      }
    });
    return () => {
      alive = false;
    };
  }, [packageName]);

  if (uri) {
    return (
      <Image
        source={{uri}}
        style={{width: size, height: size, borderRadius: size * 0.24}}
      />
    );
  }
  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: size * 0.24,
          backgroundColor: c.faint,
        },
      ]}>
      <Text style={[styles.fallbackText, {color: c.muted}]}>
        {label.slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  timer: {
    fontFamily: FONTS.mono,
    fontWeight: '400',
    letterSpacing: 0,
  },
  track: {height: 2, width: '100%', borderRadius: 1, overflow: 'hidden'},
  fill: {height: 2, borderRadius: 1},
  fallback: {alignItems: 'center', justifyContent: 'center'},
  fallbackText: {fontFamily: FONTS.mono, fontSize: 16, fontWeight: '700'},
});
