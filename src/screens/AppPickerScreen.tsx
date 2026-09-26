import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {FONTS, useTheme} from '../theme';
import {usePrefs} from '../store';
import type {RootStackParamList} from '../nav';
import {AppList} from '../components/applist';
import {Screen, StartButton, TextAction} from '../components/ui';

type Props = NativeStackScreenProps<RootStackParamList, 'AppPicker'>;

export function AppPickerScreen({navigation, route}: Props) {
  const {c} = useTheme();
  const {prefs, toggleBlocked} = usePrefs();
  const {from} = route.params;
  const count = prefs.blocked.length;

  /** Back when there is somewhere to go back to, Home otherwise. */
  const leave = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.replace('Home');
    }
  };

  const done = () => {
    if (from === 'onboarding' && navigation.canGoBack()) {
      navigation.pop();
    } else {
      leave();
    }
  };

  return (
    <Screen>
      <View style={styles.top}>
        <TextAction label="Go back" onPress={leave}>
          ← Back
        </TextAction>
        <Text
          style={[
            styles.count,
            {color: count > 0 ? c.ink : c.muted},
          ]}>
          {count === 0 ? 'None selected' : `${count} selected`}
        </Text>
      </View>

      <View style={styles.head}>
        <Text style={[styles.title, {color: c.ink}]}>
          Pick apps to block.
        </Text>
      </View>

      <View style={styles.list}>
        <AppList selected={prefs.blocked} onToggle={toggleBlocked} />
      </View>

      <View style={styles.footer}>
        <StartButton
          label={count === 0 ? 'Done' : `Done · ${count} off`}
          onPress={done}
        />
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
  count: {fontFamily: FONTS.body, fontSize: 14, fontWeight: '500'},
  head: {paddingTop: 24},
  title: {
    fontFamily: FONTS.display,
    fontSize: 36,
    marginTop: 0,
    fontWeight: '500',
  },
  list: {flex: 1, marginTop: 8},
  footer: {paddingVertical: 16},
});
