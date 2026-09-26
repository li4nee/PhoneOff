import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {FONTS, GUTTER, useTheme, RADIUS} from '../theme';
import {Ambient, type AmbientTone} from './ambient';

export function buzz(pattern: number | number[] = 12) {
  try {
    Vibration.vibrate(pattern);
  } catch {
    // Haptics are a courtesy, never a requirement.
  }
}

export function Screen({
  children,
  padded = true,
  tone = 'idle',
  breathe = false,
}: {
  children: React.ReactNode;
  padded?: boolean;
  tone?: AmbientTone;
  breathe?: boolean;
}) {
  const {c} = useTheme();
  return (
    <SafeAreaView
      edges={['top', 'bottom', 'left', 'right']}
      style={[styles.screen, {backgroundColor: c.bg}]}>
      <Ambient tone={tone} breathe={breathe} />
      <View style={padded ? styles.padded : styles.full}>{children}</View>
    </SafeAreaView>
  );
}

/**
 * The Phone Off mark: a phone whose screen has just switched off, leaving the
 * last phosphor line of a CRT power-down. Drawn from Views, no SVG dependency.
 */
export function Logo({size = 22}: {size?: number}) {
  const {c} = useTheme();
  const w = size * 0.56;
  const stroke = Math.max(1.5, size * 0.075);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: w,
        height: size,
        borderRadius: size * 0.22,
        borderWidth: stroke,
        borderColor: c.ink,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <View
        style={{
          width: w * 0.5,
          height: Math.max(2, size * 0.09),
          borderRadius: size,
          backgroundColor: c.tick,
        }}
      />
    </View>
  );
}

export function Eyebrow({children}: {children: React.ReactNode}) {
  const {c} = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[styles.eyebrow, {color: c.muted}]}>
      {children}
    </Text>
  );
}

export function Hairline() {
  const {c} = useTheme();
  return <View style={[styles.hairline, {backgroundColor: c.line}]} />;
}

export function Loading({label}: {label: string}) {
  const {c} = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="small" color={c.muted} />
      <Text style={[styles.loadingText, {color: c.muted}]}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  title,
  body,
  action,
  onAction,
}: {
  title: string;
  body: string;
  action?: string;
  onAction?: () => void;
}) {
  const {c} = useTheme();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyTitle, {color: c.ink}]}>{title}</Text>
      <Text style={[styles.emptyBody, {color: c.muted}]}>{body}</Text>
      {action && onAction && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action}
          onPress={() => {
            buzz();
            onAction();
          }}
          style={styles.emptyAction}>
          <Text style={[styles.emptyActionText, {color: c.ink}, styles.underline]}>
            {action}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** The one big action on each screen. Warm-white block, hairline lift. */
export function StartButton({
  label,
  onPress,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const {c, dark} = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{disabled: !!disabled}}
      disabled={disabled}
      onPress={() => {
        buzz(15);
        onPress();
      }}
      style={({pressed}) => [
        styles.start,
        {
          backgroundColor: c.action,
          borderColor: dark ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.18)',
          opacity: disabled ? 0.35 : pressed ? 0.88 : 1,
          transform: [{scale: pressed ? 0.985 : 1}],
        },
        dark
          ? {elevation: 0}
          : {
              shadowColor: '#000000',
              shadowOffset: {width: 0, height: 10},
              shadowOpacity: 0.16,
              shadowRadius: 22,
              elevation: 4,
            },
      ]}>
      <Text
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.startText, {color: c.onAction}]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Secondary action: hairline pill, 44pt tall. */
export function OutlineButton({
  label,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
}) {
  const {c} = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={({pressed}) => [
        styles.outline,
        {
          borderColor: c.lineStrong,
          backgroundColor: pressed ? c.glassPressed : c.glass,
        },
      ]}>
      <Text style={[styles.outlineText, {color: c.ink}]}>{label}</Text>
    </Pressable>
  );
}

/** Hairline glass card that draws its own dividers between rows. */
export function Group({children}: {children: React.ReactNode}) {
  const {c} = useTheme();
  const rows = React.Children.toArray(children);
  return (
    <View
      style={[styles.group, {backgroundColor: c.glass, borderColor: c.line}]}>
      {rows.map((row, i) => (
        <React.Fragment key={i}>
          {i > 0 && <Hairline />}
          {row}
        </React.Fragment>
      ))}
    </View>
  );
}

/** Two-way switch: quiet glass track, a green thumb is the only colour. */
export function Switch({on}: {on: boolean}) {
  const {c} = useTheme();
  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: on ? c.glassStrong : c.glass,
          borderColor: c.control,
          alignItems: on ? 'flex-end' : 'flex-start',
        },
      ]}>
      <View
        style={[styles.thumb, {backgroundColor: on ? c.tick : c.muted}]}
      />
    </View>
  );
}

/** Quiet text action. */
export function TextAction({
  children,
  onPress,
  color,
  label,
  strong,
}: {
  children: React.ReactNode;
  onPress: () => void;
  color?: string;
  label?: string;
  /** The one call-to-action style: ink, semibold, underlined. */
  strong?: boolean;
}) {
  const {c} = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={12}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={({pressed}) => ({opacity: pressed ? 0.55 : 1})}>
      <Text
        style={[
          styles.textAction,
          {color: color ?? (strong ? c.ink : c.muted)},
          strong ? styles.textActionStrong : null,
        ]}>
        {children}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1},
  padded: {flex: 1, paddingHorizontal: GUTTER},
  full: {flex: 1},
  eyebrow: {
    fontFamily: FONTS.body,
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0,
  },
  hairline: {height: StyleSheet.hairlineWidth, width: '100%'},
  outline: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineText: {fontFamily: FONTS.display, fontSize: 16, fontWeight: '500'},
  group: {
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    overflow: 'hidden',
  },
  track: {
    width: 48,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    justifyContent: 'center',
  },
  thumb: {width: 18, height: 18, borderRadius: 9},
  loading: {alignItems: 'center', paddingVertical: 48, gap: 14},
  loadingText: {fontFamily: FONTS.mono, fontSize: 14, letterSpacing: 1},
  empty: {paddingVertical: 32},
  emptyTitle: {fontFamily: FONTS.display, fontSize: 28, marginBottom: 8},
  emptyBody: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 23,
    maxWidth: 300,
  },
  underline: {textDecorationLine: 'underline'},
  emptyAction: {marginTop: 16, alignSelf: 'flex-start'},
  emptyActionText: {
    fontFamily: FONTS.mono,
    fontSize: 14,
    letterSpacing: 1,
    fontWeight: '700',
  },
  start: {
    minHeight: 62,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  startText: {
    fontFamily: FONTS.display,
    fontSize: 18,
    letterSpacing: 0,
    fontWeight: '600',
  },
  textAction: {fontFamily: FONTS.body, fontSize: 14, fontWeight: '500'},
  textActionStrong: {fontWeight: '600', textDecorationLine: 'underline'},
});
