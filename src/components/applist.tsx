import React, {useEffect, useMemo, useState} from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {FONTS, useTheme} from '../theme';
import {getInstalledApps, type InstalledApp} from '../native';
import {sortApps} from '../apps';
import {AppIcon} from './timer';
import {EmptyState, Eyebrow, Loading, TextAction, buzz} from './ui';

interface Row {
  kind: 'header' | 'app';
  key: string;
  title?: string;
  app?: InstalledApp;
}

export function AppRow({
  app,
  selected,
  onToggle,
}: {
  app: InstalledApp;
  selected: boolean;
  onToggle: () => void;
}) {
  const {c} = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{checked: selected}}
      accessibilityLabel={`${app.label}, ${selected ? 'blocked' : 'not blocked'}`}
      onPress={() => {
        buzz();
        onToggle();
      }}
      style={({pressed}) => [
        styles.row,
        {opacity: pressed ? 0.6 : 1},
      ]}>
      <AppIcon packageName={app.packageName} label={app.label} />
      <Text
        numberOfLines={1}
        style={[
          styles.name,
          {color: selected ? c.ink : c.muted},
        ]}>
        {app.label}
      </Text>
      {selected && (
        <Text style={[styles.state, {color: c.accentStrong}]}>OFF</Text>
      )}
    </Pressable>
  );
}

/** Searchable, sectioned app list. Selection state lives with the caller. */
export function AppList({
  selected,
  onToggle,
}: {
  selected: string[];
  onToggle: (pkg: string) => void;
}) {
  const {c} = useTheme();
  const [apps, setApps] = useState<InstalledApp[] | null>(null);
  const [query, setQuery] = useState('');
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setSlow(false);
    // Listing installed apps can stall on a busy phone; say so, offer a retry.
    const timer = setTimeout(() => alive && setSlow(true), 6000);
    getInstalledApps().then(list => {
      if (alive) {
        clearTimeout(timer);
        setApps(list);
      }
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [attempt]);

  const rows = useMemo<Row[]>(() => {
    if (!apps) {
      return [];
    }
    const q = query.trim().toLowerCase();
    const matches = (a: InstalledApp) =>
      q.length === 0 ||
      a.label.toLowerCase().includes(q) ||
      a.packageName.toLowerCase().includes(q);
    const out: Row[] = [];
    if (q.length > 0) {
      const filtered = apps.filter(matches).sort((a, b) => a.label.localeCompare(b.label));
      filtered.forEach(a => out.push({kind: 'app', key: a.packageName, app: a}));
      return out;
    }
    const {suggested, rest} = sortApps(apps.filter(matches));
    if (suggested.length > 0) {
      out.push({kind: 'header', key: 'h-suggested', title: 'Often the problem'});
      suggested.forEach(a => out.push({kind: 'app', key: a.packageName, app: a}));
    }
    if (rest.length > 0) {
      out.push({kind: 'header', key: 'h-all', title: 'Everything else'});
      rest.forEach(a => out.push({kind: 'app', key: a.packageName, app: a}));
    }
    return out;
  }, [apps, query]);

  if (apps === null) {
    return (
      <View>
        <Loading label={slow ? 'Still looking. This phone is slow to answer.' : 'Finding your apps…'} />
        {slow && (
          <View style={styles.retry}>
            <TextAction strong label="Try listing apps again" onPress={() => setAttempt(n => n + 1)}>
              Try again
            </TextAction>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TextInput
        accessibilityLabel="Search apps"
        placeholder="Search apps"
        placeholderTextColor={c.muted}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        autoCapitalize="none"
        style={[
          styles.search,
          {
            color: c.ink,
            borderBottomColor: c.faint,
          },
        ]}
      />
      <FlatList
        data={rows}
        keyExtractor={r => r.key}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            title="No matches"
            body="Try a different search."
          />
        }
        renderItem={({item}) => {
          if (item.kind === 'header') {
            return (
              <View style={styles.header}>
                <Eyebrow>{item.title}</Eyebrow>
              </View>
            );
          }
          const app = item.app!;
          return (
            <AppRow
              app={app}
              selected={selected.includes(app.packageName)}
              onToggle={() => onToggle(app.packageName)}
            />
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  retry: {alignItems: 'center'},
  container: {flex: 1},
  search: {
    fontFamily: FONTS.body,
    fontSize: 16,
    paddingVertical: 12,
    paddingHorizontal: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 12,
  },
  listContent: {paddingBottom: 32},
  header: {paddingTop: 24, paddingBottom: 4},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 14,
    minHeight: 60,
  },
  name: {fontFamily: FONTS.body, fontSize: 16, flex: 1},
  state: {
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 2,
    fontWeight: '700',
    width: 36,
    textAlign: 'right',
  },
});
