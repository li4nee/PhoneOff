import React, {useCallback, useEffect, useState} from 'react';
import {StatusBar} from 'react-native';
import {NavigationContainer, type Theme as NavTheme} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {FONTS, ThemeProvider, useTheme} from './src/theme';
import {PrefsProvider, usePrefs} from './src/store';
import {getLastResult, getSessionState, ensureService, caps} from './src/native';
import type {RootStackParamList} from './src/nav';
import {OnboardingScreen} from './src/screens/OnboardingScreen';
import {HomeScreen} from './src/screens/HomeScreen';
import {AppPickerScreen} from './src/screens/AppPickerScreen';
import {ActiveScreen} from './src/screens/ActiveScreen';
import {CompleteScreen} from './src/screens/CompleteScreen';
import {BlockingHelpScreen} from './src/screens/BlockingHelpScreen';
import {SettingsScreen} from './src/screens/SettingsScreen';
import {PermissionsScreen} from './src/screens/PermissionsScreen';
import {SplashMark} from './src/components/splash';

const Stack = createNativeStackNavigator<RootStackParamList>();

type Boot = 'loading' | 'onboarding' | 'home' | 'active' | 'done';

function Shell() {
  const {prefs, loaded} = usePrefs();
  const {c, dark} = useTheme();
  const [boot, setBoot] = useState<Boot>('loading');
  const [doneSummary, setDoneSummary] = useState('');
  const [splashDone, setSplashDone] = useState(false);
  const finishSplash = useCallback(() => setSplashDone(true), []);

  useEffect(() => {
    caps.setSystemBars(!dark);
  }, [dark]);

  useEffect(() => {
    if (!loaded) {
      return;
    }
    (async () => {
      // A live session always wins — jump straight back into it.
      const live = await getSessionState();
      if (live.active) {
        await ensureService();
        setBoot('active');
        return;
      }
      // Finished while the app was dead: show the payoff, once.
      const last = await getLastResult();
      if (last && last.summary) {
        setDoneSummary(last.summary);
        setBoot('done');
        return;
      }
      setBoot(prefs.onboardingDone ? 'home' : 'onboarding');
    })();
  }, [loaded, prefs.onboardingDone]);

  const navTheme: NavTheme = {
    dark,
    colors: {
      primary: c.accent,
      background: c.bg,
      card: c.bg,
      text: c.ink,
      border: c.faint,
      notification: c.accent,
    },
    fonts: {
      regular: {fontFamily: FONTS.body, fontWeight: '400'},
      medium: {fontFamily: FONTS.body, fontWeight: '500'},
      bold: {fontFamily: FONTS.body, fontWeight: '600'},
      heavy: {fontFamily: FONTS.display, fontWeight: '600'},
    },
  };

  return (
    <>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      {boot === 'loading' || !splashDone ? (
        <SplashMark onDone={finishSplash} />
      ) : (
        <NavigationContainer theme={navTheme}>
          <Stack.Navigator
            initialRouteName={
              boot === 'onboarding'
                ? 'Onboarding'
                : boot === 'active'
                  ? 'Active'
                  : boot === 'done'
                    ? 'Complete'
                    : 'Home'
            }
            screenOptions={{
              headerShown: false,
              animation: 'fade',
              contentStyle: {backgroundColor: c.bg},
            }}>
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="AppPicker" component={AppPickerScreen} />
            <Stack.Screen name="BlockingHelp" component={BlockingHelpScreen} />
            <Stack.Screen name="Active" component={ActiveScreen} />
            <Stack.Screen
              name="Complete"
              component={CompleteScreen}
              initialParams={{summary: doneSummary}}
            />
            <Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="Permissions" component={PermissionsScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      )}
    </>
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <ThemedApp />
      </PrefsProvider>
    </SafeAreaProvider>
  );
}

function ThemedApp() {
  const {prefs} = usePrefs();
  return (
    <ThemeProvider preference={prefs.theme}>
      <Shell />
    </ThemeProvider>
  );
}

export default App;
