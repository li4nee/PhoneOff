import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme, RADIUS} from '../theme';
import {usePrefs} from '../store';
import {
  endNativeSession,
  ensureService,
  fmtClock,
  fmtDurShort,
  fmtEndsAt,
  getInstalledApps,
  getLastResult,
  getSessionState,
  skipPhase,
  subscribeSessionEvents,
  type SessionSnapshot,
} from '../native';
import {summarizeBlocked} from '../apps';
import type {RootStackParamList} from '../nav';
import {BigTimer, ThinProgress} from '../components/timer';
import {OutlineButton, Screen, StartButton, buzz} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Active'>;

/** TimeDrift-style session ruler: 25 ticks with a marker drifting across. */
function SessionRuler({
  fraction,
  startLabel,
  endLabel,
}: {
  fraction: number;
  startLabel: string;
  endLabel: string;
}) {
  const {c} = useTheme();
  const clamped = Math.min(1, Math.max(0, fraction));
  return (
    <View style={styles.ruler}>
      <View style={styles.rulerLabels}>
        <Text style={[styles.rulerLabel, {color: c.muted}]}>{startLabel}</Text>
        <Text style={[styles.rulerLabel, {color: c.muted}]}>{endLabel}</Text>
      </View>
      <View style={styles.ticks}>
        {Array.from({length: 25}).map((_, i) => (
          <View
            key={i}
            style={[
              styles.tick,
              i % 6 === 0
                ? {backgroundColor: c.muted, height: 12}
                : {backgroundColor: c.faint, height: 6},
            ]}
          />
        ))}
        <View
          style={[
            styles.marker,
            {backgroundColor: c.tick, left: `${clamped * 100}%`},
          ]}
        />
      </View>
      <View style={[styles.rulerBase, {backgroundColor: c.faint}]} />
    </View>
  );
}

/** Pomodoro round dots: filled for finished rounds, ring for the rest. */
function RoundDots({current, total}: {current: number; total: number}) {
  const {c} = useTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={`Round ${Math.min(current, total)} of ${total}`}
      style={styles.dots}>
      {Array.from({length: total}).map((_, i) => (
        <View
          key={i}
          style={[
            styles.dot,
            i < current
              ? {backgroundColor: c.tick}
              : {
                  backgroundColor: 'transparent',
                  borderWidth: 1,
                  borderColor: c.line,
                },
          ]}
        />
      ))}
    </View>
  );
}

export function ActiveScreen({navigation}: Props) {
  const {c} = useTheme();
  const {prefs} = usePrefs();
  const [snap, setSnap] = useState<SessionSnapshot | null>(null);
  const [labels, setLabels] = useState(new Map<string, string>());
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const alive = useRef(true);
  const gone = useRef(false);
  /** Blocked count frozen while the session runs — the payoff trusts the receipt, not live prefs. */
  const blockedCount = useRef<number | null>(null);

  const totalForPrefs = () =>
    prefs.mode === 'pomodoro'
      ? prefs.focusSec * 4 + prefs.breakSec * 3
      : prefs.defaultDurationSec;

  const goComplete = (summary: string) => {
    if (gone.current) {
      return;
    }
    gone.current = true;
    navigation.replace('Complete', {
      summary,
      totalLabel: fmtClock(totalForPrefs()),
      appsOff: blockedCount.current ?? prefs.blocked.length,
    });
  };

  const resolveIdle = () => {
    // Session vanished (finished, reboot, revoked). A stored completion
    // takes us to the payoff screen, otherwise home.
    getLastResult().then(r => {
      if (!alive.current) {
        return;
      }
      if (r?.summary) {
        goComplete(r.summary);
      } else if (!gone.current) {
        gone.current = true;
        navigation.replace('Home');
      }
    });
  };

  useEffect(() => {
    alive.current = true;
    getInstalledApps()
      .then(list => {
        if (!alive.current) {
          return;
        }
        const m = new Map<string, string>();
        list.forEach(a => m.set(a.packageName, a.label));
        setLabels(m);
      })
      .catch(() => {});
    const unsub = subscribeSessionEvents({
      onTick: s => alive.current && setSnap(s),
      onPhase: s => {
        if (alive.current) {
          setSnap(s);
          if (s.phaseType === 'break') {
            buzz([0, 30, 80, 60]);
          } else {
            buzz(20);
          }
        }
      },
      onComplete: info => {
        if (alive.current) {
          // Consume the stored result so a later cold boot won't replay it.
          getLastResult().catch(() => null);
          goComplete(info.summary);
        }
      },
    });
    const poll = setInterval(() => {
      getSessionState().then(s => {
        if (!alive.current || gone.current) {
          return;
        }
        if (!s.active) {
          resolveIdle();
        } else {
          setSnap(s);
        }
      });
    }, 1000);
    return () => {
      alive.current = false;
      unsub();
      clearInterval(poll);
    };
  }, [navigation]);

  useFocusEffect(
    useCallback(() => {
      ensureService();
      getSessionState().then(s => {
        if (!s.active) {
          resolveIdle();
        } else {
          setSnap(s);
        }
      });
    }, [navigation]),
  );

  // Freeze the blocked count on first sight of the running session.
  useEffect(() => {
    if (snap && blockedCount.current === null) {
      blockedCount.current = (snap.blockedApps ?? prefs.blocked).length;
    }
  }, [snap, prefs.blocked]);

  const confirmEnd = () => {
    buzz();
    setConfirmingEnd(true);
  };

  const dismissEnd = () => {
    buzz();
    setConfirmingEnd(false);
  };

  const doEnd = async () => {
    setConfirmingEnd(false);
    await endNativeSession();
    navigation.replace('Home');
  };

  const skipPart = async () => {
    buzz();
    await skipPhase();
  };

  const remaining = snap?.remainingSec ?? 0;
  const total = snap?.totalSec ?? 1;
  const fraction = 1 - remaining / Math.max(1, total);
  const isBreak = snap?.phaseType === 'break';
  const blocked = snap?.blockedApps ?? prefs.blocked;
  const phaseIdx = snap?.phaseIndex ?? 0;
  const phaseCount = snap?.phaseCount ?? 1;
  const isPomodoro = phaseCount > 1;
  const round = isPomodoro ? Math.min(4, Math.floor(phaseIdx / 2) + 1) : 0;
  const finishedRounds = isPomodoro ? (isBreak ? round : round - 1) : 0;
  const roundLabel = isPomodoro ? ` · Round ${round} of 4` : '';
  const percent = Math.round(fraction * 100);

  return (
    <Screen
      padded={false}
      tone={isBreak ? 'break' : 'focus'}
      breathe={!isBreak}>
      <View style={styles.inner}>
        <View style={styles.top}>
          <View
            accessibilityRole="header"
            style={[styles.phase, {borderColor: c.line, backgroundColor: c.glass}]}>
            <View
              style={[
                styles.phaseDot,
                {backgroundColor: isBreak ? c.muted : c.tick},
              ]}
            />
            <Text style={[styles.phaseText, {color: c.ink}]}>
              {isBreak ? `Break${roundLabel}` : `Focus${roundLabel}`}
            </Text>
          </View>
          <OutlineButton
            label="End"
            accessibilityLabel="End session"
            onPress={confirmEnd}
          />
        </View>

        <View style={styles.center}>
          <BigTimer seconds={remaining} size={150} />
          <View style={styles.progress}>
            <ThinProgress fraction={fraction} />
          </View>
          {isPomodoro && (
            <RoundDots current={finishedRounds} total={4} />
          )}
          <Text style={[styles.meta, {color: c.muted}]}>
            {isBreak
              ? 'Everything is available'
              : blocked.length === 0
                ? 'Timer only'
                : summarizeBlocked(blocked, labels)}
            {!isPomodoro ? ` · ${percent}% through` : ''}
          </Text>
          {snap?.endsAt ? (
            <Text style={[styles.until, {color: c.muted}]}>
              until {fmtEndsAt(snap.endsAt)}
            </Text>
          ) : null}
          {isPomodoro && (
            <View style={styles.skipRow}>
              <OutlineButton
                label={isBreak ? 'Skip break' : 'Skip to break'}
                onPress={skipPart}
              />
            </View>
          )}
        </View>

        <View style={styles.bottom}>
          <SessionRuler
            fraction={fraction}
            startLabel={
              snap?.endsAt
                ? fmtEndsAt(snap.endsAt - total * 1000).toUpperCase()
                : ''
            }
            endLabel={snap?.endsAt ? fmtEndsAt(snap.endsAt).toUpperCase() : ''}
          />
          <Text style={[styles.hint, {color: c.ink}]}>Put the phone down.</Text>
        </View>
      </View>

      <Modal
        visible={confirmingEnd}
        transparent
        animationType="fade"
        onRequestClose={dismissEnd}
        accessibilityViewIsModal>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Keep going. Dismiss."
          onPress={dismissEnd}
          style={styles.backdrop}>
          <Pressable
            accessibilityLabel="End session early?"
            onPress={() => {}}
            style={[
              styles.sheet,
              {backgroundColor: c.card, borderColor: c.line},
              {
                shadowColor: '#000000',
                shadowOffset: {width: 0, height: 12},
                shadowOpacity: 0.35,
                shadowRadius: 28,
                elevation: 8,
              },
            ]}>
            <Text style={[styles.sheetLeft, {color: c.muted}]}>
              {fmtDurShort(remaining)} left
            </Text>
            <Text style={[styles.sheetTitle, {color: c.ink}]}>End early?</Text>
            <Text style={[styles.sheetBody, {color: c.muted}]}>
              The timer stops and your apps return.
            </Text>
            <View style={styles.sheetKeep}>
              <StartButton label="Keep going" onPress={dismissEnd} />
            </View>
            <View style={styles.sheetEnd}>
              <OutlineButton
                label="End session"
                accessibilityLabel="End the session now"
                onPress={doEnd}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  inner: {flex: 1, paddingHorizontal: 28},
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  center: {flex: 1, justifyContent: 'center'},
  progress: {marginTop: 26, marginBottom: 14},
  dots: {flexDirection: 'row', gap: 10, marginBottom: 14},
  dot: {width: 7, height: 7, borderRadius: 4},
  meta: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
  },
  until: {fontFamily: FONTS.body, fontSize: 14, marginTop: 4},
  skipRow: {alignItems: 'flex-start', marginTop: 22},
  phase: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
  },
  phaseDot: {width: 8, height: 8, borderRadius: 4},
  phaseText: {fontFamily: FONTS.body, fontSize: 16, fontWeight: '500'},
  bottom: {paddingBottom: 32},
  ruler: {marginBottom: 22},
  rulerLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  rulerLabel: {fontFamily: FONTS.mono, fontSize: 12, letterSpacing: 0.5},
  ticks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 16,
    marginRight: 2,
  },
  tick: {width: 1, borderRadius: 1},
  marker: {
    position: 'absolute',
    width: 2,
    height: 22,
    top: -3,
    borderRadius: 1,
    transform: [{translateX: -1}],
    marginRight: 2,
  },
  rulerBase: {height: StyleSheet.hairlineWidth, marginTop: 6},
  hint: {fontFamily: FONTS.body, fontSize: 14, textAlign: 'center', opacity: 0.8},
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  sheet: {
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS,
    padding: 28,
  },
  sheetLeft: {fontFamily: FONTS.body, fontSize: 14},
  sheetTitle: {
    fontFamily: FONTS.display,
    fontSize: 28,
    lineHeight: 38,
    marginTop: 12,
    fontWeight: '500',
  },
  sheetBody: {
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 23,
    marginTop: 10,
  },
  sheetKeep: {marginTop: 24},
  sheetEnd: {marginTop: 12},
});
