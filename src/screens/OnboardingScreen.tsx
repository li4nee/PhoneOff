import React, {useCallback, useEffect, useState} from 'react';
import {AppState, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme} from '../theme';
import {usePrefs} from '../store';
import {caps} from '../native';
import type {RootStackParamList} from '../nav';
import {AppList} from '../components/applist';
import {BigTimer} from '../components/timer';
import {Hairline, Logo, Screen, StartButton, TextAction, buzz} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

function PermissionRow({
  title,
  why,
  granted,
  actionLabel,
  onAction,
}: {
  title: string;
  why: string;
  granted: boolean;
  actionLabel: string;
  onAction: () => void;
}) {
  const {c} = useTheme();
  return (
    <View style={styles.permRow}>
      <View style={styles.permText}>
        <Text style={[styles.permTitle, {color: c.ink}]}>{title}</Text>
        <Text style={[styles.permWhy, {color: c.muted}]}>{why}</Text>
      </View>
      {granted ? (
        <Text style={[styles.permDone, {color: c.accentStrong}]}>On</Text>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}: ${actionLabel}`}
          hitSlop={12}
          onPress={() => {
            buzz();
            onAction();
          }}
          style={({pressed}) => [
            styles.permActionWrap,
            {opacity: pressed ? 0.55 : 1},
          ]}>
          <Text style={[styles.permAction, {color: c.ink, textDecorationLine: 'underline'}]}>
            {actionLabel}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export function OnboardingScreen({navigation}: Props) {
  const {c} = useTheme();
  const {prefs, update, toggleBlocked} = usePrefs();
  const [step, setStep] = useState(0);
  const [blocking, setBlocking] = useState(false);
  const [notifs, setNotifs] = useState(true);

  const refresh = useCallback(() => {
    caps.isAccessibilityEnabled().then(setBlocking).catch(() => {});
    caps.hasPostNotifications().then(setNotifs).catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const finish = () => {
    update({onboardingDone: true});
    navigation.replace('Home');
  };

  return (
    <Screen>
      <View style={styles.top}>
        <View style={styles.brand}>
          <Logo size={20} />
          <Text style={[styles.wordmark, {color: c.ink}]}>PHONE OFF</Text>
        </View>
        <Text style={[styles.page, {color: c.muted}]}>0{step + 1} / 03</Text>
      </View>

      <View style={styles.body}>
        {step === 0 && (
          <>
            <Text style={[styles.hero, {color: c.ink}]}>
              Choose your time.{'\n'}Leave your phone alone.
            </Text>
            <View style={styles.timerWrap}>
              <BigTimer seconds={1500} size={110} />
            </View>
            <Text style={[styles.sub, {color: c.muted}]}>
              A focus timer that keeps distracting apps closed while you work,
              study, or rest. Nothing else.
            </Text>
          </>
        )}

        {step === 1 && (
          <>
            <Text style={[styles.hero, {color: c.ink}]}>
              Two small requests.
            </Text>
            <Text style={[styles.sub, {color: c.muted}]}>
              Phone Off would like your permission for two things. Both are
              your choice, you may say no, and you can change your mind at any
              time. Nothing ever leaves your phone.
            </Text>
            <View style={styles.perms}>
              <PermissionRow
                title="Notifications"
                why="So your countdown stays visible and Phone Off can tell you when your time is up. Recommended."
                granted={notifs}
                actionLabel="Allow"
                onAction={async () => {
                  await caps.requestPostNotifications();
                  setTimeout(refresh, 400);
                }}
              />
              <Hairline />
              <PermissionRow
                title="App blocking"
                why="Needed only if you want apps blocked. Phone Off notices when an app you chose is opened and takes you back out. It sees only the app's name, never your messages or screen."
                granted={blocking}
                actionLabel="Show me how"
                onAction={() => navigation.navigate('BlockingHelp')}
              />
              <Hairline />
            </View>
            <TextAction
              strong
              label="See everything Phone Off asks for"
              onPress={() => navigation.navigate('Permissions')}>
              See everything it asks for, and why →
            </TextAction>
            <Text style={[styles.sub, {color: c.muted}]}>
              You may skip both. The timer works either way.
            </Text>
          </>
        )}

        {step === 2 && (
          <>
            <Text style={[styles.heroSmall, {color: c.ink}]}>
              Pick your distractions.
            </Text>
            <View style={styles.listWrap}>
              <AppList selected={prefs.blocked} onToggle={toggleBlocked} />
            </View>
          </>
        )}
      </View>

      <View style={styles.footer}>
        {step < 2 ? (
          <StartButton
            label={step === 0 ? 'Continue' : blocking ? 'Continue' : 'Skip for now'}
            onPress={() => {
              setStep(step + 1);
            }}
          />
        ) : (
          <StartButton
            label={prefs.blocked.length > 0 ? `Done · ${prefs.blocked.length} off` : 'Done'}
            onPress={finish}
          />
        )}
        {step > 0 && (
          <View style={styles.back}>
            <TextAction
              label="Go back one step"
              onPress={() => {
                buzz();
                setStep(step - 1);
              }}>
              ← Back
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
  brand: {flexDirection: 'row', alignItems: 'center', gap: 10},
  wordmark: {
    fontFamily: FONTS.mono,
    fontSize: 14,
    letterSpacing: 4,
    fontWeight: '700',
  },
  page: {fontFamily: FONTS.mono, fontSize: 14},
  body: {flex: 1, paddingTop: 40},
  hero: {
    fontFamily: FONTS.display,
    fontSize: 36,
    lineHeight: 46,
    letterSpacing: -0.5,
    marginTop: 0,
    fontWeight: '500',
  },
  heroSmall: {
    fontFamily: FONTS.display,
    fontSize: 36,
    lineHeight: 40,
    marginTop: 16,
    marginBottom: 8,
    fontWeight: '500',
  },
  timerWrap: {marginVertical: 32},
  sub: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 320,
    marginTop: 16,
  },
  perms: {marginTop: 28},
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    gap: 16,
  },
  permText: {flex: 1},
  permTitle: {fontFamily: FONTS.body, fontSize: 16, fontWeight: '600'},
  permWhy: {fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, marginTop: 4},
  permAction: {fontFamily: FONTS.body, fontSize: 14, fontWeight: '600'},
  permActionWrap: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  permDone: {fontFamily: FONTS.body, fontSize: 14, fontWeight: '500'},
  listWrap: {flex: 1, marginTop: 8},
  footer: {paddingVertical: 16},
  back: {alignItems: 'center', marginTop: 18},
});
