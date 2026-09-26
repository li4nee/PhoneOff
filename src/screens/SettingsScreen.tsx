import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme, type ThemeName, RADIUS, RADIUS_INNER} from '../theme';
import {usePrefs} from '../store';
import {fmtDur} from '../native';
import type {RootStackParamList} from '../nav';
import {Eyebrow, Group, Screen, Switch, TextAction, buzz} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

const MIN_STEP = 300; // 5 min
const MAX_SEC = 12 * 3600;

function Stepper({
  label,
  valueSec,
  onChange,
  minSec,
}: {
  label: string;
  valueSec: number;
  onChange: (sec: number) => void;
  minSec: number;
}) {
  const {c} = useTheme();
  const step = (dir: 1 | -1) => {
    buzz();
    const granule = valueSec < 600 ? 60 : MIN_STEP;
    onChange(Math.min(MAX_SEC, Math.max(minSec, valueSec + dir * granule)));
  };
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, {color: c.ink}]}>{label}</Text>
      <View style={styles.stepper}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          hitSlop={14}
          disabled={valueSec <= minSec}
          onPress={() => step(-1)}
          onLongPress={() => {
            buzz();
            onChange(Math.min(MAX_SEC, Math.max(minSec, valueSec - 1800)));
          }}
          style={[styles.stepTouch, {borderColor: c.line, opacity: valueSec <= minSec ? 0.25 : 1}]}>
          <Text style={[styles.stepBtn, {color: c.ink}]}>−</Text>
        </Pressable>
        <Text
          maxFontSizeMultiplier={1.2}
          style={[styles.stepVal, {color: c.ink}]}>
          {fmtDur(valueSec)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          hitSlop={14}
          disabled={valueSec >= MAX_SEC}
          onPress={() => step(1)}
          onLongPress={() => {
            buzz();
            onChange(Math.min(MAX_SEC, Math.max(minSec, valueSec + 1800)));
          }}
          style={[styles.stepTouch, {borderColor: c.line, opacity: valueSec >= MAX_SEC ? 0.25 : 1}]}>
          <Text style={[styles.stepBtn, {color: c.ink}]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const {c} = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{checked: value}}
      accessibilityLabel={label}
      onPress={() => {
        buzz();
        onChange(!value);
      }}
      style={styles.row}>
      <Text style={[styles.rowLabel, {color: c.ink}]}>{label}</Text>
      <Switch on={value} />
    </Pressable>
  );
}

function Link({
  label,
  hint,
  status,
  onPress,
}: {
  label: string;
  hint: string;
  status?: string;
  onPress: () => void;
}) {
  const {c} = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={styles.row}>
      <View style={styles.linkText}>
        <Text style={[styles.rowLabel, {color: c.ink}]}>{label}</Text>
        <Text style={[styles.linkHint, {color: c.muted}]}>{hint}</Text>
      </View>
      {status ? (
        <View style={styles.status}>
          <View
            style={[
              styles.statusDot,
              status === 'ON'
                ? {backgroundColor: c.tick}
                : {borderColor: c.muted, borderWidth: 1.5},
            ]}
          />
          <Text style={[styles.statusText, {color: c.muted}]}>
            {status === 'ON' ? 'On' : 'Off'}
          </Text>
        </View>
      ) : (
        <Text style={[styles.chev, {color: c.muted}]}>›</Text>
      )}
    </Pressable>
  );
}

const THEMES: {id: ThemeName; label: string}[] = [
  {id: 'system', label: 'System'},
  {id: 'light', label: 'Light'},
  {id: 'dark', label: 'Dark'},
];

export function SettingsScreen({navigation}: Props) {
  const {c} = useTheme();
  const {prefs, update} = usePrefs();

  return (
    <Screen>
      <View style={styles.top}>
        <TextAction label="Go back" onPress={() => navigation.goBack()}>
          ← Back
        </TextAction>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}>
        <Text
          accessibilityRole="header"
          style={[styles.title, {color: c.ink}]}>
          Settings
        </Text>

        <View style={styles.groupTop}>
          <Group>
            <Stepper
              label="Focus length"
              valueSec={prefs.defaultDurationSec}
              minSec={120}
              onChange={v => update({defaultDurationSec: v})}
            />
            <Link
              label="Blocked apps"
              hint={
                prefs.blocked.length === 0
                  ? 'None selected'
                  : `${prefs.blocked.length} selected`
              }
              onPress={() => navigation.navigate('AppPicker', {from: 'settings'})}
            />
          </Group>
        </View>

        <View style={styles.groupHead}>
          <Eyebrow>Pomodoro</Eyebrow>
        </View>
        <Group>
          <Stepper
            label="Focus"
            valueSec={prefs.focusSec}
            minSec={120}
            onChange={v => update({focusSec: v})}
          />
          <Stepper
            label="Break"
            valueSec={prefs.breakSec}
            minSec={60}
            onChange={v => update({breakSec: v})}
          />
          <View style={styles.row}>
            <Text style={[styles.linkHint, {color: c.muted, marginTop: 0}]}>
              Four rounds, with a break between each.
            </Text>
          </View>
        </Group>

        <View style={styles.groupHead}>
          <Eyebrow>Finishing</Eyebrow>
        </View>
        <Group>
          <Toggle
            label="Sound"
            value={prefs.sound}
            onChange={v => update({sound: v})}
          />
          <Toggle
            label="Vibration"
            value={prefs.vibration}
            onChange={v => update({vibration: v})}
          />
        </Group>

        <View style={styles.groupHead}>
          <Eyebrow>Appearance</Eyebrow>
        </View>
        <View
          accessibilityRole="radiogroup"
          style={[styles.themeRow, {borderColor: c.line, backgroundColor: c.glass}]}>
          {THEMES.map(t => {
            const active = prefs.theme === t.id;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="radio"
                accessibilityState={{checked: active}}
                onPress={() => {
                  buzz();
                  update({theme: t.id});
                }}
                style={[
                  styles.themeBtn,
                  active
                    ? {backgroundColor: c.glassStrong, borderColor: c.lineStrong}
                    : {borderColor: 'transparent'},
                ]}>
                <Text
                  style={[
                    styles.themeText,
                    {color: active ? c.ink : c.muted},
                  ]}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.groupHead}>
          <Eyebrow>System</Eyebrow>
        </View>
        <Group>
          <Link
            label="Permissions"
            hint="What Phone Off asks for, why, and how to allow it. Every one is your choice."
            onPress={() => navigation.navigate('Permissions')}
          />
        </Group>

        <View style={styles.groupHead}>
          <Eyebrow>About</Eyebrow>
        </View>
        <Text style={[styles.about, {color: c.muted}]}>
          No account. No tracking. No cloud. Your data stays on your
          phone.
        </Text>
        <Text style={[styles.version, {color: c.muted}]}>Phone Off · 1.0</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {paddingTop: 8, alignItems: 'flex-start'},
  scroll: {paddingTop: 20, paddingBottom: 48},
  title: {fontFamily: FONTS.display, fontSize: 36, fontWeight: '500'},
  groupTop: {marginTop: 22},
  groupHead: {marginTop: 30, marginBottom: 10},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    minHeight: 60,
  },
  rowLabel: {fontFamily: FONTS.body, fontSize: 16},
  stepper: {flexDirection: 'row', alignItems: 'center', gap: 10},
  stepTouch: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtn: {fontFamily: FONTS.display, fontSize: 24, paddingHorizontal: 4},
  stepVal: {
    fontFamily: FONTS.mono,
    fontSize: 16,
    fontWeight: '700',
    minWidth: 64,
    textAlign: 'center',
  },
  status: {flexDirection: 'row', alignItems: 'center', gap: 8},
  statusDot: {width: 8, height: 8, borderRadius: 4},
  statusText: {fontFamily: FONTS.body, fontSize: 14},
  chev: {fontFamily: FONTS.body, fontSize: 24},
  linkText: {flex: 1, paddingRight: 16},
  linkHint: {fontFamily: FONTS.body, fontSize: 14, marginTop: 4, lineHeight: 19},
  themeRow: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  themeBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS_INNER,
    borderWidth: StyleSheet.hairlineWidth,
  },
  themeText: {fontFamily: FONTS.display, fontSize: 16, fontWeight: '500'},
  about: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 14,
    maxWidth: 320,
  },
  version: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    marginTop: 20,
    letterSpacing: 1,
  },
});
