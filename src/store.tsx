import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {ThemeName} from './theme';

export type Mode = 'single' | 'pomodoro';

export interface Prefs {
  onboardingDone: boolean;
  hasStartedOnce: boolean;
  defaultDurationSec: number;
  customDurationSec: number;
  blocked: string[];
  mode: Mode;
  focusSec: number;
  breakSec: number;
  sound: boolean;
  vibration: boolean;
  theme: ThemeName;
}

const DEFAULTS: Prefs = {
  onboardingDone: false,
  hasStartedOnce: false,
  defaultDurationSec: 1500,
  customDurationSec: 3600,
  blocked: [],
  mode: 'single',
  focusSec: 1500,
  breakSec: 300,
  sound: true,
  vibration: true,
  theme: 'system',
};

const KEY = 'phoneoff:prefs:v1';

interface PrefsContextValue {
  prefs: Prefs;
  loaded: boolean;
  update: (patch: Partial<Prefs>) => void;
  toggleBlocked: (pkg: string) => void;
}

const PrefsContext = createContext<PrefsContextValue>({
  prefs: DEFAULTS,
  loaded: false,
  update: () => {},
  toggleBlocked: () => {},
});

export function PrefsProvider({children}: {children: React.ReactNode}) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setPrefs({...DEFAULTS, ...parsed});
        }
      } catch {
        // Corrupt prefs: fall back to defaults, stay local-first.
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  const update = useCallback((patch: Partial<Prefs>) => {
    setPrefs(prev => {
      const next = {...prev, ...patch};
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const toggleBlocked = useCallback((pkg: string) => {
    setPrefs(prev => {
      const has = prev.blocked.includes(pkg);
      const blocked = has
        ? prev.blocked.filter(p => p !== pkg)
        : [...prev.blocked, pkg];
      const next = {...prev, blocked};
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({prefs, loaded, update, toggleBlocked}),
    [prefs, loaded, update, toggleBlocked],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): PrefsContextValue {
  return useContext(PrefsContext);
}
