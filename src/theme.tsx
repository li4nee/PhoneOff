import React, {createContext, useContext, useMemo} from 'react';
import {useColorScheme} from 'react-native';

export type ThemeName = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface Palette {
  bg: string;
  ink: string;
  muted: string;
  faint: string;
  /** Signature phosphor green — fills, glows. On paper it is the deep green. */
  accent: string;
  /** The START block: phosphor on dark, deep green on paper. */
  action: string;
  /** Text on the START block. */
  onAction: string;
  /** Text-safe green on the current background (AA for small text). */
  accentStrong: string;
  onAccent: string;
  card: string;
  /** Hairline border, the TimeDrift 12%-warm-white rule. */
  line: string;
  /** Hairline border for selected / hovered surfaces. */
  lineStrong: string;
  /** Lifted glass fill for selected surfaces. */
  glassStrong: string;
  /** Faintest glass step: resting rows and wells. */
  glassFaint: string;
  /** Pressed / raised glass step. */
  glassPressed: string;
  /** Border for controls that carry no text (switch track): 3:1 against bg. */
  control: string;
  /** Frosted-fill for inputs and quiet containers over the ambient art. */
  glass: string;
  /** Selection + progress green: phosphor in the dark, deep ink-green on paper. */
  tick: string;
  /** Solid hue for the stacked radial glow in the ambient layer. */
  aura: string;
  /** Faint cool fill for the ambient background layer. */
  auraCool: string;
  /** Deepening wash that settles the bottom of the ambient layer. */
  shade: string;
  /** Dimmer behind modal sheets. */
  scrim: string;
}

const LIGHT: Palette = {
  bg: '#F2F1EC',
  ink: '#141416',
  muted: '#5E5E59',
  faint: '#DEDDD5',
  accent: '#066E20',
  action: '#141416',
  onAction: '#F2F1EC',
  accentStrong: '#066E20',
  onAccent: '#FFFFFF',
  card: '#FFFFFF',
  line: 'rgba(20,20,22,0.13)',
  lineStrong: 'rgba(20,20,22,0.34)',
  glass: 'rgba(20,20,22,0.035)',
  glassStrong: 'rgba(20,20,22,0.075)',
  glassFaint: 'rgba(20,20,22,0.02)',
  glassPressed: 'rgba(20,20,22,0.12)',
  control: 'rgba(20,20,22,0.52)',
  tick: '#066E20',
  aura: '#066E20',
  auraCool: 'rgba(22,23,27,0.0)',
  shade: 'rgba(22,23,27,0.0)',
  scrim: 'rgba(20,20,22,0.45)',
};

/** Warm-white on true black. Green is a mark, never a surface. */
export const DARK: Palette = {
  bg: '#060606',
  ink: '#E9E7E0',
  muted: '#8C8C87',
  faint: '#222220',
  accent: '#00FF3C',
  action: '#ECE9E0',
  onAction: '#0A0A09',
  accentStrong: '#00FF3C',
  onAccent: '#031203',
  card: '#0E0E0D',
  line: 'rgba(237,233,222,0.15)',
  lineStrong: 'rgba(237,233,222,0.34)',
  glass: 'rgba(237,233,222,0.055)',
  glassStrong: 'rgba(237,233,222,0.11)',
  glassFaint: 'rgba(237,233,222,0.02)',
  glassPressed: 'rgba(237,233,222,0.13)',
  control: 'rgba(237,233,222,0.42)',
  tick: '#00FF3C',
  aura: '#EDE9DE',
  auraCool: 'rgba(255,255,255,0)',
  shade: 'rgba(0,0,0,0.42)',
  scrim: 'rgba(0,0,0,0.7)',
};

export const FONTS = {
  /** Neo-grotesque headlines — the editorial voice. */
  display: 'SpaceGrotesk',
  /** UI body. */
  body: 'Inter',
  /** Time, eyebrows, numeric labels — the TimeDrift signature. */
  mono: 'SpaceMono',
};

export interface Theme {
  dark: boolean;
  c: Palette;
}

const ThemeContext = createContext<Theme>({dark: true, c: DARK});

export function ThemeProvider({
  preference,
  children,
}: {
  preference: ThemeName;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const resolved: ResolvedTheme =
    preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const value = useMemo<Theme>(
    () => ({dark: resolved === 'dark', c: resolved === 'dark' ? DARK : LIGHT}),
    [resolved],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/** One crisp radius, the TimeDrift 0.5rem. Circles and pills stay circles and pills. */
export const RADIUS = 8;
/** Minimum touch target (Android guideline). */
export const TOUCH = 48;
/** Inner radius for a control nested in a 3pt padded container of RADIUS. */
export const RADIUS_INNER = 5;

/** The whole type scale. Nothing else. */
export const TYPE = {xs: 12, sm: 14, md: 16, lg: 18, xl: 20, xxl: 24, display: 28, title: 36} as const;

/** 28pt editorial gutters used across every screen. */
export const GUTTER = 28;
