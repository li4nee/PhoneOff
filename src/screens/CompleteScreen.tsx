import React, {useEffect} from 'react';
import {StyleSheet, Text, Vibration, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme} from '../theme';
import {usePrefs} from '../store';
import {
  buildPlan,
  startNativeSession,
  caps,
} from '../native';
import type {RootStackParamList} from '../nav';
import {Screen, StartButton, TextAction, buzz} from '../components/ui';
import {LitPhone} from '../components/litphone';

type Props = NativeStackScreenProps<RootStackParamList, 'Complete'>;

export function CompleteScreen({navigation, route}: Props) {
  const {c} = useTheme();
  const {prefs, update} = usePrefs();
  const {summary, totalLabel, appsOff} = route.params;
  const offCount = appsOff ?? prefs.blocked.length;

  useEffect(() => {
    try {
      Vibration.vibrate([0, 120, 120, 240]);
    } catch {
      // Optional.
    }
  }, []);

  const startAgain = async () => {
    if (!(await caps.hasPostNotifications())) {
      await caps.requestPostNotifications();
    }
    const focusSec =
      prefs.mode === 'pomodoro' ? prefs.focusSec : prefs.defaultDurationSec;
    const phases = buildPlan(prefs.mode, focusSec, prefs.breakSec, prefs.blocked);
    const ok = await startNativeSession(phases, prefs.sound, prefs.vibration);
    if (ok) {
      update({hasStartedOnce: true});
      navigation.replace('Active');
    } else {
      navigation.replace('Home');
    }
  };

  return (
    <Screen tone="idle">
      <View style={styles.body}>
        <LitPhone />
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.2}
          style={[styles.title, {color: c.ink}]}>
          Time's up.
        </Text>
        <Text style={[styles.sub, {color: c.muted}]}>
          {summary || 'Your phone is yours again.'}
        </Text>
        <Text style={[styles.proof, {color: c.muted}]}>
          {offCount === 0
            ? 'Timer only'
            : `${offCount} ${offCount === 1 ? 'app' : 'apps'} stayed off`}
          {totalLabel ? ` · ${totalLabel} held` : ''}
        </Text>
      </View>
      <View style={styles.footer}>
        <StartButton label="Start again" onPress={startAgain} />
        <View style={styles.home}>
          <TextAction
            label="Go home"
            onPress={() => {
              buzz();
              navigation.replace('Home');
            }}>
            Home
          </TextAction>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {flex: 1, justifyContent: 'center'},
  title: {
    fontFamily: FONTS.display,
    fontSize: 36,
    fontWeight: '500',
    marginTop: 28,
  },
  sub: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 25,
    marginTop: 10,
    maxWidth: 300,
  },
  proof: {
    fontFamily: FONTS.mono,
    fontSize: 14,
    marginTop: 18,
  },
  footer: {paddingVertical: 16},
  home: {alignItems: 'center', marginTop: 18},
});
