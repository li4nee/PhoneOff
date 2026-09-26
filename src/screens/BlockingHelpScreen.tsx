import React, {useCallback, useEffect, useState} from 'react';
import {AppState, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme, RADIUS} from '../theme';
import {caps} from '../native';
import type {RootStackParamList} from '../nav';
import {Hairline, Screen, StartButton, TextAction, buzz} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'BlockingHelp'>;

function Step({n, children}: {n: string; children: React.ReactNode}) {
  const {c} = useTheme();
  return (
    <Text style={[styles.step, {color: c.muted}]}>
      <Text style={[styles.stepNum, {color: c.ink}]}>{n} · </Text>
      {children}
    </Text>
  );
}

/**
 * The one place that teaches blocking. Watches the switch live — focus,
 * app-active, and a short poll — so the moment it flips on, this page
 * says so without a restart.
 */
export function BlockingHelpScreen({navigation}: Props) {
  const {c} = useTheme();
  const [blocking, setBlocking] = useState(false);
  const [listener, setListener] = useState(false);

  const refresh = useCallback(() => {
    caps.isAccessibilityEnabled().then(setBlocking).catch(() => {});
    caps.isNotificationAccessEnabled().then(setListener).catch(() => {});
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        refresh();
      }
    });
    const poll = setInterval(refresh, 1500);
    return () => {
      sub.remove();
      clearInterval(poll);
    };
  }, [refresh]);

  return (
    <Screen tone="idle">
      <View style={styles.top}>
        <TextAction label="Go back" onPress={() => navigation.goBack()}>
          ← Back
        </TextAction>
        <Text style={[styles.status, {color: blocking ? c.accentStrong : c.muted}]}>
          {blocking ? 'ON' : 'OFF'}
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}>
        <Text style={[styles.hero, {color: c.ink}]}>
          {blocking ? 'Blocking is on.' : 'Turn blocking on.'}
        </Text>
        {blocking ? (
          <Text style={[styles.sub, {color: c.muted}]}>
            Phone Off can step you back out of blocked apps. Nothing to do
            here — go start a session.
          </Text>
        ) : (
          <>
          <View style={[styles.card, styles.disclosure, {backgroundColor: c.glass, borderColor: c.line}]}>
            <Text accessibilityRole="header" style={[styles.disclosureTitle, {color: c.ink}]}>
              What this access does
            </Text>
            <Text style={[styles.disclosureBody, {color: c.muted}]}>
              Phone Off uses Android's Accessibility service for one job: to
              notice when an app you chose to block is opened during a focus
              session, so it can take you back out.
            </Text>
            <Text style={[styles.disclosureBody, {color: c.muted}]}>
              It sees only the name of the app that opens. It never reads
              text, passwords, messages or anything on your screen, and it
              never sends anything off your phone. You can turn it off any
              time in Android settings.
            </Text>
          </View>
          <View style={[styles.card, styles.stepsCard, {backgroundColor: c.glass, borderColor: c.line}]}>
            <Step n="1">
              Tap{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>
                Agree and open settings
              </Text>{' '}
              below. If your phone allows it, you land right on Phone Off's
              own switch. Skip to step 3.
            </Step>
            <Step n="2">
              Landed on a list instead? Open{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>
                Downloaded apps
              </Text>{' '}
              (Xiaomi, Redmi and POCO: Downloaded apps. Samsung: Installed
              apps. Some phones: Installed services), then tap{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>
                Phone Off blocker
              </Text>
              . It is not under Accessibility menu or Accessibility
              shortcuts.
            </Step>
            <Step n="3">
              Turn the switch on and confirm. Come back here. This page shows
              On by itself.
            </Step>
          </View>
          <View style={[styles.card, styles.helpCard, {backgroundColor: c.glass, borderColor: c.line}]}>
            <Text accessibilityRole="header" style={[styles.disclosureTitle, {color: c.ink}]}>
              Doesn't work? Says “App was denied access” or “Controlled by restricted setting”?
            </Text>
            <Text style={[styles.disclosureBody, {color: c.muted}]}>
              Android 13 and newer locks this switch for apps that did not
              come from Google Play until you allow it once. Do this:
            </Text>
            <Step n="1">
              Long-press the Phone Off icon on your home screen and tap{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>App info</Text>{' '}
              (or tap Open app info below).
            </Step>
            <Step n="2">
              Tap the ⋮ at the top right and choose{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>
                Allow restricted settings
              </Text>
              . Confirm with your PIN or fingerprint. If ⋮ isn't there, look
              for a “Restricted settings” row lower on the page.
            </Step>
            <Step n="3">
              Go back to Accessibility, then Downloaded apps, then{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>
                Phone Off blocker
              </Text>{' '}
              and turn it on.
            </Step>
            <View style={styles.helpAction}>
              <TextAction strong label="Open Phone Off app info" onPress={caps.openAppInfo}>
                Open app info →
              </TextAction>
              <TextAction strong label="Open Accessibility settings" onPress={caps.openAccessibilitySettings}>
                Open Accessibility →
              </TextAction>
            </View>
          </View>
          </>
        )}

        <View style={styles.silence}>
          <Hairline />
          <View style={styles.silenceRow}>
            <Text style={[styles.silenceLabel, {color: c.ink}]}>
              Silence their alerts
            </Text>
            <Text
              style={[
                styles.status,
                {color: listener ? c.accentStrong : c.muted},
              ]}>
              {listener ? 'ON' : 'OFF'}
            </Text>
          </View>
          <Text style={[styles.silenceBody, {color: c.muted}]}>
            Blocked apps can still ping you during focus. Silence them
            in two taps. Phone Off only checks which app an alert came
            from, never its contents, and hidden alerts are gone for good.
          </Text>
          <View style={[styles.card, styles.silenceCard, {backgroundColor: c.glass, borderColor: c.line}]}>
            <Step n="1">
              Tap the button below. It opens Notification access.
            </Step>
            <Step n="2">
              Turn{' '}
              <Text style={{color: c.ink, fontWeight: '700'}}>
                Phone Off silencer
              </Text>{' '}
              on, then come back. This flips to ON by itself.
            </Step>
          </View>
          {!listener && (
            <View style={styles.silenceAction}>
              <TextAction
                label="Open notification access settings"
                strong
                onPress={() => {
                  buzz();
                  caps.openNotificationAccessSettings();
                }}>
                Open settings →
              </TextAction>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <StartButton
          label={blocking ? 'Done' : 'Agree and open settings'}
          onPress={() => {
            if (blocking) {
              navigation.goBack();
            } else {
              caps.openAccessibilitySettings();
            }
          }}
        />
        {!blocking && (
          <View style={styles.skip}>
            <TextAction
              label="Go back without enabling"
              onPress={() => {
                buzz();
                navigation.goBack();
              }}>
              Skip for now
            </TextAction>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  status: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 2,
    fontWeight: '700',
  },
  scroll: {flexGrow: 1, paddingTop: 40, paddingBottom: 24},
  disclosure: {padding: 16, marginBottom: 12},
  disclosureTitle: {fontFamily: FONTS.body, fontSize: 16, fontWeight: '600'},
  disclosureBody: {fontFamily: FONTS.body, fontSize: 14, lineHeight: 21, marginTop: 8},
  hero: {
    fontFamily: FONTS.display,
    fontSize: 36,
    lineHeight: 40,
    marginTop: 0,
    fontWeight: '500',
  },
  sub: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 320,
    marginTop: 16,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS,
    padding: 18,
    marginTop: 28,
    gap: 14,
  },
  silenceCard: {marginTop: 16},
  stepsCard: {marginTop: 0},
  helpCard: {marginTop: 12},
  helpAction: {alignItems: 'flex-start', gap: 4},
  step: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
  },
  stepNum: {fontFamily: FONTS.mono, fontSize: 14, fontWeight: '700'},
  silence: {marginTop: 30},
  silenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
  },
  silenceLabel: {fontFamily: FONTS.body, fontSize: 16, fontWeight: '600'},
  silenceBody: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  silenceAction: {marginTop: 12, alignItems: 'flex-start'},
  footer: {paddingVertical: 16},
  skip: {alignItems: 'center', marginTop: 18},
});
