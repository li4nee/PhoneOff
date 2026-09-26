import React, {useCallback, useEffect, useState} from 'react';
import {AppState, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, RADIUS, useTheme} from '../theme';
import {caps} from '../native';
import type {RootStackParamList} from '../nav';
import {OutlineButton, Screen, TextAction} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'Permissions'>;

/** Makers whose own task killers are known to stop background services. */
const AGGRESSIVE_MAKERS = [
  'xiaomi',
  'redmi',
  'poco',
  'oppo',
  'realme',
  'oneplus',
  'vivo',
  'iqoo',
  'huawei',
  'honor',
  'samsung',
  'asus',
  'tecno',
  'infinix',
  'itel',
];

interface CardProps {
  title: string;
  badge: string;
  granted: boolean | null;
  why: string;
  does: string;
  never: string;
  skip: string;
  actionLabel: string;
  onAction: () => void;
  extra?: React.ReactNode;
}

function Line({label, children}: {label: string; children: string}) {
  const {c} = useTheme();
  return (
    <Text style={[styles.line, {color: c.muted}]}>
      <Text style={{color: c.ink, fontWeight: '600'}}>{label} </Text>
      {children}
    </Text>
  );
}

function PermissionCard(p: CardProps) {
  const {c} = useTheme();
  return (
    <View style={[styles.card, {backgroundColor: c.glass, borderColor: c.line}]}>
      <View style={styles.head}>
        <Text
          accessibilityRole="header"
          style={[styles.title, {color: c.ink}]}>
          {p.title}
        </Text>
        <View style={styles.status}>
          <View
            style={[
              styles.dot,
              p.granted
                ? {backgroundColor: c.tick}
                : {borderColor: c.muted, borderWidth: 1.5},
            ]}
          />
          <Text style={[styles.statusText, {color: c.muted}]}>
            {p.granted === null ? '' : p.granted ? 'Allowed' : 'Not allowed'}
          </Text>
        </View>
      </View>
      <Text style={[styles.badge, {color: c.muted}]}>{p.badge}</Text>
      <Line label="Why Phone Off asks.">{p.why}</Line>
      <Line label="What it does.">{p.does}</Line>
      <Line label="What it never does.">{p.never}</Line>
      {p.granted ? (
        <Text style={[styles.done, {color: c.ink}]}>
          Thank you. This is allowed, so there is nothing more to do.
        </Text>
      ) : (
        <>
          <Text style={[styles.skip, {color: c.muted}]}>{p.skip}</Text>
          <View style={styles.action}>
            <OutlineButton label={p.actionLabel} onPress={p.onAction} />
          </View>
        </>
      )}
      {p.extra}
    </View>
  );
}

export function PermissionsScreen({navigation}: Props) {
  const {c} = useTheme();
  const [notifs, setNotifs] = useState<boolean | null>(null);
  const [blocking, setBlocking] = useState<boolean | null>(null);
  const [listener, setListener] = useState<boolean | null>(null);
  const [battery, setBattery] = useState<boolean | null>(null);
  const [notifHint, setNotifHint] = useState(false);
  const [maker, setMaker] = useState('');

  useEffect(() => {
    caps.getManufacturer().then(setMaker).catch(() => {});
  }, []);

  const refresh = useCallback(() => {
    caps.hasPostNotifications().then(setNotifs).catch(() => setNotifs(null));
    caps.isAccessibilityEnabled().then(setBlocking).catch(() => setBlocking(null));
    caps.isNotificationAccessEnabled().then(setListener).catch(() => setListener(null));
    caps.isBatteryExempt().then(setBattery).catch(() => setBattery(null));
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const askNotifications = async () => {
    await caps.requestPostNotifications();
    setTimeout(async () => {
      const ok = await caps.hasPostNotifications();
      setNotifs(ok);
      // Android stops showing its own pop-up after two refusals.
      setNotifHint(!ok);
    }, 400);
  };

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
          style={[styles.hero, {color: c.ink}]}>
          Permissions
        </Text>
        <Text style={[styles.intro, {color: c.muted}]}>
          Phone Off asks for as little as it can. Every permission below is your
          choice. You may say no to any of them, and you can change your mind at
          any time in Android Settings. Here is what each one is for, in plain
          words.
        </Text>

        <PermissionCard
          title="Notifications"
          badge="Recommended"
          granted={notifs}
          why="So your countdown stays visible while you focus, and so Phone Off can tell you when your time is up."
          does="Shows one quiet notification while a session runs, and one when it ends."
          never="Never sends promotions, offers or reminders."
          skip="You may skip this. The timer still works, but you might not see it or notice when it finishes."
          actionLabel="Allow notifications"
          onAction={askNotifications}
          extra={
            notifHint && !notifs ? (
              <View style={styles.hint}>
                <Text style={[styles.skip, {color: c.muted}]}>
                  If no pop-up appeared, Android needs you to allow it in
                  settings. Thank you for your patience.
                </Text>
                <TextAction strong label="Open notification settings" onPress={caps.openNotificationSettings}>
                  Open notification settings →
                </TextAction>
              </View>
            ) : null
          }
        />

        <PermissionCard
          title="App blocking"
          badge="Needed only if you want apps blocked"
          granted={blocking}
          why="Android only lets one app close another if you give it Accessibility access. Phone Off uses it for a single job: to notice when an app you chose to block is opened during a focus session, and take you back out."
          does="Sees only the name of the app that opens."
          never="Never reads your messages, passwords or anything on your screen, and never sends anything from your phone."
          skip="You may skip this if you only want a timer."
          actionLabel="Show me how to turn it on"
          onAction={() => navigation.navigate('BlockingHelp')}
        />

        <PermissionCard
          title="Silence alerts from blocked apps"
          badge="Optional"
          granted={listener}
          why="So blocked apps cannot ping you while you focus. This uses Android's Notification access."
          does="Hides alerts from the apps you chose to block, during a focus session only."
          never="Never reads what an alert says, never saves it and never shares it. Hidden alerts are removed for good."
          skip="You may skip this. Blocked apps will simply be able to send alerts as usual."
          actionLabel="Show me how to turn it on"
          onAction={() => navigation.navigate('BlockingHelp')}
        />

        <PermissionCard
          title="Battery"
          badge="Optional"
          granted={battery}
          why="Some phones stop background apps to save power. Allowing Phone Off helps a long or overnight session keep counting on time."
          does="Only lets the timer keep running. It does not use extra battery when no session is running."
          never="Never runs in the background when you are not in a session."
          skip="You may skip this. Short sessions are normally fine without it."
          actionLabel="Open battery settings"
          onAction={caps.openBatterySettings}
        />

        {AGGRESSIVE_MAKERS.some(m => maker.includes(m)) && (
          <PermissionCard
            title="Keep running in the background"
            badge="Recommended on your phone"
            granted={null}
            why="Your phone's maker adds its own app cleaner on top of Android. It can stop Phone Off's timer and blocker mid-session, even with every permission above allowed."
            does="Opens your phone's own page where you can allow Phone Off to start and run in the background."
            never="Never runs anything when you are not in a session."
            skip="You may skip this, but if blocking stops working during a session, this is the fix."
            actionLabel="Open background settings"
            onAction={caps.openAutostartSettings}
          />
        )}

        <View style={[styles.note, {borderColor: c.line}]}>
          <Text style={[styles.noteTitle, {color: c.ink}]}>
            Nothing to do for these
          </Text>
          <Text style={[styles.line, {color: c.muted}]}>
            Android gives Phone Off some things automatically, and none of them
            ask you anything: ending your session on time with an exact alarm,
            vibrating to signal the end, keeping the timer awake while a
            session runs, and picking a session back up after your phone
            restarts.
          </Text>
          <Text style={[styles.line, {color: c.muted}]}>
            Phone Off has no internet permission at all. Nothing you do here,
            or anywhere in the app, ever leaves your phone.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: {paddingTop: 8, alignItems: 'flex-start'},
  scroll: {paddingTop: 20, paddingBottom: 56},
  hero: {fontFamily: FONTS.display, fontSize: 36, fontWeight: '500'},
  intro: {fontFamily: FONTS.body, fontSize: 16, lineHeight: 25, marginTop: 12},
  card: {
    marginTop: 16,
    padding: 16,
    borderRadius: RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  head: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12},
  title: {flex: 1, fontFamily: FONTS.display, fontSize: 20, fontWeight: '500'},
  status: {flexDirection: 'row', alignItems: 'center', gap: 8},
  dot: {width: 8, height: 8, borderRadius: 4},
  statusText: {fontFamily: FONTS.body, fontSize: 14},
  badge: {fontFamily: FONTS.body, fontSize: 14, marginTop: -4},
  line: {fontFamily: FONTS.body, fontSize: 14, lineHeight: 21},
  skip: {fontFamily: FONTS.body, fontSize: 14, lineHeight: 21},
  done: {fontFamily: FONTS.body, fontSize: 14, lineHeight: 21, fontWeight: '500'},
  action: {alignItems: 'flex-start', marginTop: 2},
  hint: {gap: 6},
  note: {
    marginTop: 24,
    paddingTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  noteTitle: {fontFamily: FONTS.body, fontSize: 16, fontWeight: '600'},
});
