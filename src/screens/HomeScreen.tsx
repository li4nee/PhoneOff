import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useFocusEffect, type NavigationProp, useNavigation} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme, RADIUS, RADIUS_INNER, TOUCH} from '../theme';
import {usePrefs, type Mode} from '../store';
import {
  buildPlan,
  caps,
  fmtDur,
  fmtEndsAt,
  getInstalledApps,
  getSessionState,
  startNativeSession,
} from '../native';
import type {RootStackParamList} from '../nav';
import {AppIcon, BigTimer} from '../components/timer';
import {
  Screen,
  StartButton,
  TextAction,
  buzz,
} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

const PRESETS = [1500, 3000, 5400, 7200]; // 25m 50m 90m 2h
const MAX_ICONS = 4;

function Tile({
  big,
  unit,
  selected,
  label,
  onPress,
}: {
  big: string;
  unit: string;
  selected: boolean;
  label: string;
  onPress: () => void;
}) {
  const {c} = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{checked: selected}}
      accessibilityLabel={`${label}${selected ? ', selected' : ''}`}
      onPress={() => {
        buzz();
        onPress();
      }}
      style={({pressed}) => [
        styles.tile,
        {
          backgroundColor: pressed
            ? c.glassPressed
            : selected
              ? c.glassStrong
              : c.glass,
          borderColor: selected ? c.lineStrong : c.line,
        },
      ]}>
      <Text
        maxFontSizeMultiplier={1.5}
        style={[styles.durNum, {color: selected ? c.ink : c.muted}]}>
        {big}
      </Text>
      <Text style={[styles.durUnit, {color: c.muted}]}>{unit}</Text>
      {selected && <View style={[styles.tileDot, {backgroundColor: c.tick}]} />}
    </Pressable>
  );
}

function DurationOption({
  seconds,
  selected,
  onPress,
}: {
  seconds: number;
  selected: boolean;
  onPress: () => void;
}) {
  const mins = Math.round(seconds / 60);
  const isHours = mins >= 60 && mins % 60 === 0;
  return (
    <Tile
      big={String(isHours ? mins / 60 : mins)}
      unit={isHours ? 'hr' : 'min'}
      selected={selected}
      label={fmtDur(seconds)}
      onPress={onPress}
    />
  );
}

export function HomeScreen({navigation}: Props) {
  const {c} = useTheme();
  const {prefs, update} = usePrefs();
  const nav = useNavigation<NavigationProp<RootStackParamList>>();
  const [focusLen, setFocusLen] = useState(
    prefs.mode === 'pomodoro' ? prefs.focusSec : prefs.defaultDurationSec,
  );
  const [customSec, setCustomSec] = useState(prefs.customDurationSec);
  const [customOpen, setCustomOpen] = useState(() => {
    const v =
      prefs.mode === 'pomodoro' ? prefs.focusSec : prefs.defaultDurationSec;
    return !PRESETS.includes(v);
  });
  const [mode, setMode] = useState(prefs.mode);
  const [blockingOn, setBlockingOn] = useState(false);
  /** Notification access is granted but the phone is not letting the silencer run. */
  const [silencerDown, setSilencerDown] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(false);
  const askedNotifications = useRef(false);

  /** Ask kindly, once per launch, before Android's own pop-up appears. */
  const askNotifications = () =>
    new Promise<void>(resolve => {
      Alert.alert(
        'May Phone Off show a notification?',
        'It shows your timer while a session runs and tells you when it ends. Android will ask you next. If you say no, the timer still works.',
        [
          {text: 'Not now', style: 'cancel', onPress: () => resolve()},
          {
            text: 'Continue',
            onPress: async () => {
              await caps.requestPostNotifications();
              resolve();
            },
          },
        ],
        {cancelable: true, onDismiss: () => resolve()},
      );
    });
  const [confirmTimerOnly, setConfirmTimerOnly] = useState(false);
  const [labels, setLabels] = useState(new Map<string, string>());

  /** The Home tiles and the Settings steppers edit one value, live. */
  const persistLen = (sec: number) => {
    if (mode === 'pomodoro') {
      update({focusSec: sec});
    } else {
      update({defaultDurationSec: sec});
    }
  };

  const switchMode = (m: Mode) => {
    buzz();
    setMode(m);
    update({mode: m});
    const v = m === 'pomodoro' ? prefs.focusSec : prefs.defaultDurationSec;
    setFocusLen(v);
    setCustomSec(prefs.customDurationSec);
    setCustomOpen(!PRESETS.includes(v));
  };

  const checkSilencer = () => {
    caps
      .isNotificationAccessEnabled()
      .then(async granted => {
        // Give Android a moment to bind after the request to rebind.
        const ok = granted ? await caps.isNotificationSilencerConnected() : true;
        setSilencerDown(granted && !ok);
      })
      .catch(() => {});
  };

  useFocusEffect(
    useCallback(() => {
      getSessionState().then(s => {
        if (s.active) {
          navigation.replace('Active');
        }
      });
      caps.isAccessibilityEnabled().then(setBlockingOn).catch(() => {});
      checkSilencer();
      getInstalledApps()
        .then(list => {
          const m = new Map<string, string>();
          list.forEach(a => m.set(a.packageName, a.label));
          setLabels(m);
        })
        .catch(() => {});
    }, [navigation]),
  );

  // Pick up the blocking switch the moment the user returns — no restart.
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        caps.isAccessibilityEnabled().then(setBlockingOn).catch(() => {});
        checkSilencer();
      }
    });
    return () => sub.remove();
  }, []);

  const effectiveSec = customOpen ? customSec : focusLen;
  const totalSec =
    mode === 'pomodoro'
      ? effectiveSec * 4 + prefs.breakSec * 3
      : effectiveSec;
  const needsBlockingConfirm = prefs.blocked.length > 0 && !blockingOn;

  // A fresh trust decision whenever the blocking facts change.
  useEffect(() => {
    setConfirmTimerOnly(false);
  }, [blockingOn, prefs.blocked.length]);

  const startTimerOnly = () => {
    setConfirmTimerOnly(true);
    start(true);
  };

  const start = async (force = false) => {
    if (starting) {
      return;
    }
    if (prefs.blocked.length === 0 && !force) {
      buzz();
      nav.navigate('AppPicker', {from: 'home'});
      return;
    }
    // Two-tap gate: apps are chosen but blocking is off. Say so out loud
    // instead of silently running a timer-only session.
    if (needsBlockingConfirm && !confirmTimerOnly && !force) {
      buzz();
      setConfirmTimerOnly(true);
      return;
    }
    setStarting(true);
    setStartError(false);
    try {
      if (!(await caps.hasPostNotifications()) && !askedNotifications.current) {
        askedNotifications.current = true;
        await askNotifications();
      }
      const phases = buildPlan(mode, effectiveSec, prefs.breakSec, prefs.blocked);
      update(
        mode === 'pomodoro'
          ? {
              focusSec: effectiveSec,
              customDurationSec: customSec,
              mode,
              hasStartedOnce: true,
            }
          : {
              defaultDurationSec: effectiveSec,
              customDurationSec: customSec,
              mode,
              hasStartedOnce: true,
            },
      );
      const ok = await startNativeSession(phases, prefs.sound, prefs.vibration);
      if (ok) {
        navigation.replace('Active');
      } else {
        setStartError(true);
      }
    } finally {
      setStarting(false);
    }
  };

  const customGranule = customSec < 600 ? 1 : 5;

  const adjustCustom = (dir: 1 | -1, mins?: number) => {
    buzz();
    const stepMin = mins ?? customGranule;
    const next = Math.min(
      12 * 3600,
      Math.max(120, customSec + dir * stepMin * 60),
    );
    setCustomSec(next);
    persistLen(next);
  };

  const adjustBreak = (deltaSec: number) => {
    buzz();
    update({
      breakSec: Math.min(3600, Math.max(60, prefs.breakSec + deltaSec)),
    });
  };

  const noApps = prefs.blocked.length === 0;
  const startLabel = starting
    ? 'Starting…'
    : noApps
      ? 'Choose apps first'
      : confirmTimerOnly
        ? 'Tap again for timer-only'
        : 'Start';

  const endsPreview = fmtEndsAt(Date.now() + totalSec * 1000);

  return (
    <Screen tone="idle">
      <View style={styles.top}>
        <View style={styles.brand}>
          <Text style={[styles.wordmark, {color: c.ink}]}>PHONE OFF</Text>
        </View>
        <TextAction label="Open settings" onPress={() => nav.navigate('Settings')}>
          Settings
        </TextAction>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          <Text style={[styles.setFor, {color: c.muted}]}>SET FOR</Text>
          <BigTimer quiet seconds={totalSec} size={104} />
          <Text style={[styles.heroSub, {color: c.muted}]}>
            {mode === 'pomodoro'
              ? `${fmtDur(effectiveSec)} focus × 4 · ${fmtDur(prefs.breakSec)} breaks · ends ${endsPreview}`
              : `Ends ${endsPreview}`}
          </Text>
        </View>

        <View style={styles.section}>
          <Text
            accessibilityRole="header"
            style={[styles.sectionTitle, {color: c.muted}]}>
            WHAT STAYS OFF
          </Text>
          <View
            style={[
              styles.card,
              {backgroundColor: c.glass, borderColor: c.line},
            ]}>
            {noApps ? (
              <View style={styles.emptyApps}>
                <Text style={[styles.emptyBody, {color: c.muted}]}>
                  No apps yet. Pick the ones that pull you away.
                </Text>
                <TextAction
                  strong
                  label="Pick the apps to block"
                  onPress={() => nav.navigate('AppPicker', {from: 'home'})}>
                  Pick apps →
                </TextAction>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${prefs.blocked.length} blocked ${prefs.blocked.length === 1 ? 'app' : 'apps'}: ${prefs.blocked.map(p => labels.get(p) ?? p).join(', ')}. Change blocked apps.`}
                onPress={() => {
                  buzz();
                  nav.navigate('AppPicker', {from: 'home'});
                }}
                style={({pressed}) => [
                  styles.strip,
                  {backgroundColor: pressed ? c.glassPressed : 'transparent'},
                ]}>
                {prefs.blocked.slice(0, MAX_ICONS).map(p => (
                  <AppIcon
                    key={p}
                    packageName={p}
                    label={labels.get(p) ?? p}
                    size={40}
                  />
                ))}
                {prefs.blocked.length > MAX_ICONS && (
                  <View style={[styles.more, {backgroundColor: c.faint}]}>
                    <Text style={[styles.moreText, {color: c.ink}]}>
                      +{prefs.blocked.length - MAX_ICONS}
                    </Text>
                  </View>
                )}
                <View
                  style={[
                    styles.more,
                    {borderColor: c.lineStrong, borderWidth: StyleSheet.hairlineWidth},
                  ]}>
                  <Text style={[styles.moreText, {color: c.muted}]}>+</Text>
                </View>
              </Pressable>
            )}
            <View style={[styles.cardRule, {backgroundColor: c.line}]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                blockingOn
                  ? 'Blocking is on'
                  : 'Blocking is off. Open the blocking setup page.'
              }
              disabled={blockingOn}
              onPress={() => {
                buzz();
                nav.navigate('BlockingHelp');
              }}
              style={({pressed}) => [
                styles.status,
                {backgroundColor: pressed ? c.glassPressed : 'transparent'},
              ]}>
              <View
                style={[
                  styles.statusDot,
                  blockingOn
                    ? {backgroundColor: c.tick}
                    : {borderColor: c.muted, borderWidth: 1.5},
                ]}
              />
              <Text style={[styles.statusText, {color: c.ink}]}>
                {blockingOn ? 'Blocking on' : 'Blocking off'}
              </Text>
              {!blockingOn && (
                <Text style={[styles.statusCta, {color: c.ink}]}>Turn on →</Text>
              )}
            </Pressable>
          {silencerDown && prefs.blocked.length > 0 && (
            <>
              <View style={[styles.cardRule, {backgroundColor: c.line}]} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Alerts from blocked apps can still get through. Your phone is stopping Phone Off from running. Open the fix."
                onPress={() => {
                  buzz();
                  nav.navigate('Permissions');
                }}
                style={({pressed}) => [
                  styles.status,
                  {backgroundColor: pressed ? c.glassPressed : 'transparent'},
                ]}>
                <View
                  style={[styles.statusDot, {borderColor: c.muted, borderWidth: 1.5}]}
                />
                <Text style={[styles.statusText, styles.silencerText, {color: c.ink}]}>
                  Alerts can still get through
                </Text>
                <Text style={[styles.statusCta, {color: c.ink}]}>Fix →</Text>
              </Pressable>
            </>
          )}
          </View>
          {confirmTimerOnly && (
            <Text style={[styles.checkWarn, {color: c.ink}]}>
              Blocking is off, so this run is timer-only.
            </Text>
          )}
        </View>

        <View
          accessibilityRole="radiogroup"
          style={[styles.modes, {borderColor: c.line, backgroundColor: c.glass}]}>
          {(['single', 'pomodoro'] as const).map(m => (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityState={{checked: mode === m}}
              onPress={() => switchMode(m)}
              style={[
                styles.modeBtn,
                mode === m
                  ? {backgroundColor: c.glassStrong, borderColor: c.lineStrong}
                  : {borderColor: 'transparent'},
              ]}>
              <Text
                style={[
                  styles.modeText,
                  {color: mode === m ? c.ink : c.muted},
                ]}>
                {m === 'single' ? 'Single' : 'Pomodoro'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.durs}>
          {PRESETS.map(sec => (
            <DurationOption
              key={sec}
              seconds={sec}
              selected={!customOpen && focusLen === sec}
              onPress={() => {
                setCustomOpen(false);
                setFocusLen(sec);
                persistLen(sec);
              }}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{checked: customOpen}}
          accessibilityLabel={`Custom time${customOpen ? `, ${fmtDur(customSec)}, selected` : ''}`}
          onPress={() => {
            buzz();
            setCustomOpen(true);
          }}
          style={({pressed}) => [
            styles.customCard,
            {
              backgroundColor: pressed
                ? c.glassPressed
                : customOpen
                  ? c.glassStrong
                  : c.glass,
              borderColor: customOpen ? c.lineStrong : c.line,
            },
          ]}>
          <View style={styles.customLead}>
            <Text style={[styles.customText, {color: customOpen ? c.ink : c.muted}]}>
              Custom
            </Text>
            {customOpen && (
              <View style={[styles.customDot, {backgroundColor: c.tick}]} />
            )}
          </View>
          {customOpen ? (
            <View style={styles.customSteps}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Decrease custom time by ${customGranule} ${customGranule === 1 ? 'minute' : 'minutes'}. Long-press for 30 minutes.`}
                hitSlop={8}
                disabled={customSec <= 120}
                onPress={() => adjustCustom(-1)}
                onLongPress={() => adjustCustom(-1, 30)}
                style={[styles.stepBtn, {opacity: customSec <= 120 ? 0 : 1}]}>
                <Text style={[styles.stepText, {color: c.ink}]}>−</Text>
              </Pressable>
              <Text
                maxFontSizeMultiplier={1.5}
                style={[styles.stepVal, {color: c.ink}]}>
                {fmtDur(customSec)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increase custom time by ${customGranule} ${customGranule === 1 ? 'minute' : 'minutes'}. Long-press for 30 minutes.`}
                hitSlop={8}
                onPress={() => adjustCustom(1)}
                onLongPress={() => adjustCustom(1, 30)}
                style={styles.stepBtn}>
                <Text style={[styles.stepText, {color: c.ink}]}>+</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={[styles.customHint, {color: c.muted}]}>Any length</Text>
          )}
        </Pressable>

        {mode === 'pomodoro' && (
          <View
            style={[
              styles.stepper,
              styles.breakCard,
              {backgroundColor: c.glass, borderColor: c.line},
            ]}>
            <Text style={[styles.breakLabel, {color: c.muted}]}>BREAK</Text>
            <View style={styles.breakSteps}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Decrease break. Long-press for 10 minutes less."
                hitSlop={16}
                disabled={prefs.breakSec <= 60}
                onPress={() =>
                  adjustBreak(prefs.breakSec < 600 ? -60 : -300)
                }
                onLongPress={() => adjustBreak(-600)}
                style={[styles.stepBtn, {opacity: prefs.breakSec <= 60 ? 0 : 1}]}>
                <Text style={[styles.stepText, {color: c.ink}]}>−</Text>
              </Pressable>
              <Text
                maxFontSizeMultiplier={1.5}
                style={[styles.stepVal, {color: c.ink}]}>
                {fmtDur(prefs.breakSec)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Increase break. Long-press for 10 minutes more."
                hitSlop={16}
                disabled={prefs.breakSec >= 3600}
                onPress={() =>
                  adjustBreak(prefs.breakSec < 600 ? 60 : 300)
                }
                onLongPress={() => adjustBreak(600)}
                style={[styles.stepBtn, {opacity: prefs.breakSec >= 3600 ? 0 : 1}]}>
                <Text style={[styles.stepText, {color: c.ink}]}>+</Text>
              </Pressable>
            </View>
          </View>
        )}


      </ScrollView>

      <View style={styles.footer}>
        {startError && (
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.error, {borderColor: c.lineStrong, backgroundColor: c.glass}]}>
            <View style={[styles.errorDot, {borderColor: c.ink}]} />
            <View style={styles.errorText}>
              <Text style={[styles.errorTitle, {color: c.ink}]}>
                The timer didn't start
              </Text>
              <Text style={[styles.errorBody, {color: c.muted}]}>
                Turn blocking on, or close Phone Off and open it again, then
                tap Start.
              </Text>
            </View>
          </View>
        )}
        <StartButton
          label={startLabel}
          disabled={starting}
          onPress={() => start()}
        />
        {noApps && (
          <View style={styles.timerOnly}>
            <TextAction label="Start a timer without blocking" onPress={startTimerOnly}>
              Start timer only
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
    paddingBottom: 4,
  },
  brand: {flexDirection: 'row', alignItems: 'center', gap: 10},
  wordmark: {
    fontFamily: FONTS.mono,
    fontSize: 14,
    letterSpacing: 4,
    fontWeight: '700',
  },
  scroll: {paddingBottom: 24},
  hero: {paddingTop: 18, paddingBottom: 4},
  setFor: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: '700',
    marginBottom: 4,
  },
  heroSub: {
    fontFamily: FONTS.body,
    fontSize: 14,
    marginTop: 8,
  },
  modes: {
    flexDirection: 'row',
    marginTop: 22,
    padding: 3,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modeBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: TOUCH,
    borderRadius: RADIUS_INNER,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modeText: {fontFamily: FONTS.display, fontSize: 16, fontWeight: '500'},
  durs: {flexDirection: 'row', gap: 8, marginTop: 12},
  customCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    marginTop: 8,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  customLead: {flexDirection: 'row', alignItems: 'center', gap: 10},
  customText: {fontFamily: FONTS.display, fontSize: 18, fontWeight: '500'},
  customDot: {width: 6, height: 6, borderRadius: 3},
  customHint: {fontFamily: FONTS.body, fontSize: 14, paddingRight: 8},
  customSteps: {flexDirection: 'row', alignItems: 'center'},
  timerOnly: {alignItems: 'center'},
  tile: {
    flex: 1,
    minHeight: 88,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  tileDot: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  durNum: {
    fontFamily: FONTS.mono,
    fontSize: 28,
    fontWeight: '700',
  },
  durUnit: {fontFamily: FONTS.body, fontSize: 14},
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 4,
  },
  stepBtn: {padding: 12, minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center'},
  stepText: {fontFamily: FONTS.display, fontSize: 28},
  stepVal: {
    fontFamily: FONTS.mono,
    fontSize: 20,
    fontWeight: '700',
  },
  breakCard: {marginTop: 12},
  breakLabel: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 2,
    fontWeight: '700',
    paddingLeft: 8,
  },
  breakSteps: {flexDirection: 'row', alignItems: 'center'},
  section: {paddingTop: 28, paddingBottom: 6},
  sectionTitle: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: '700',
  },
  emptyApps: {padding: 14},
  emptyBody: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 10,
  },
  card: {
    marginTop: 14,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
  },
  cardRule: {height: StyleSheet.hairlineWidth},
  more: {
    width: 44,
    height: 44,
    borderRadius: RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: {fontFamily: FONTS.mono, fontSize: 16, fontWeight: '700'},
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  statusCta: {
    marginLeft: 'auto',
    fontFamily: FONTS.body,
    fontSize: 14,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  statusDot: {width: 10, height: 10, borderRadius: 5},
  statusText: {fontFamily: FONTS.body, fontSize: 16},
  silencerText: {flexShrink: 1},
  checkWarn: {
    fontFamily: FONTS.body,
    fontSize: 14,
    marginTop: 2,
    fontWeight: '600',
  },
  footer: {paddingVertical: 16, gap: 12},
  error: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    marginTop: 5,
  },
  errorText: {flex: 1},
  errorTitle: {fontFamily: FONTS.body, fontSize: 16, fontWeight: '600'},
  errorBody: {
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
});
