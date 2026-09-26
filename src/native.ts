import {DeviceEventEmitter, NativeModules} from 'react-native';

const Session = NativeModules.PhoneOffSession;
const Apps = NativeModules.PhoneOffApps;

export interface InstalledApp {
  packageName: string;
  label: string;
}

export interface SessionSnapshot {
  active: boolean;
  phaseType?: 'focus' | 'break';
  phaseIndex?: number;
  phaseCount?: number;
  remainingSec?: number;
  totalSec?: number;
  endsAt?: number;
  blockedApps?: string[];
}

export interface PhaseDef {
  type: 'focus' | 'break';
  seconds: number;
  apps: string[];
}

const noop = async (): Promise<any> => null;

function guard<T extends object>(mod: any): T {
  return new Proxy(({} as T), {
    get: (_t, prop) => {
      if (mod && typeof mod[prop as string] === 'function') {
        return (...args: any[]) => (mod[prop as string] as Function)(...args);
      }
      return noop;
    },
  });
}

const session = guard<any>(Session);
const apps = guard<any>(Apps);

export async function getSessionState(): Promise<SessionSnapshot> {
  try {
    const s = await session.getSessionState();
    return s ?? {active: false};
  } catch {
    return {active: false};
  }
}

export async function startNativeSession(
  phases: PhaseDef[],
  sound: boolean,
  vibration: boolean,
): Promise<boolean> {
  try {
    const plan = JSON.stringify({phases});
    await session.startSession(plan, sound, vibration);
    return true;
  } catch {
    return false;
  }
}

export async function endNativeSession(): Promise<void> {
  try {
    await session.endSession();
  } catch {
    // Already gone — nothing to do.
  }
}

/** Jump to the next phase now (skipping the last phase finishes). */
export async function skipPhase(): Promise<boolean> {
  try {
    return !!(await session.skipPhase());
  } catch {
    return false;
  }
}

export async function ensureService(): Promise<void> {
  try {
    await session.ensureService();
  } catch {
    // The poll loop will surface a dead session honestly.
  }
}

export async function getLastResult(): Promise<{summary: string; at: number} | null> {
  try {
    return (await session.getLastResult()) ?? null;
  } catch {
    return null;
  }
}

export async function getInstalledApps(): Promise<InstalledApp[]> {
  try {
    return (await apps.getInstalledApps()) ?? [];
  } catch {
    return [];
  }
}

const iconCache = new Map<string, string>();

export async function getAppIcon(packageName: string): Promise<string | null> {
  const hit = iconCache.get(packageName);
  if (hit) {
    return hit;
  }
  try {
    const uri: string | null = await apps.getAppIcon(packageName);
    if (uri) {
      iconCache.set(packageName, uri);
    }
    return uri;
  } catch {
    return null;
  }
}

// ---------- capabilities ----------

export const caps = {
  hasUsageAccess: async (): Promise<boolean> => {
    try {
      return !!(await session.hasUsageAccess());
    } catch {
      return false;
    }
  },
  isAccessibilityEnabled: async (): Promise<boolean> => {
    try {
      return !!(await session.isAccessibilityEnabled());
    } catch {
      return false;
    }
  },
  isNotificationAccessEnabled: async (): Promise<boolean> => {
    try {
      return !!(await session.isNotificationAccessEnabled());
    } catch {
      return false;
    }
  },
  isNotificationSilencerConnected: async (): Promise<boolean> => {
    try {
      return !!(await session.isNotificationSilencerConnected());
    } catch {
      return true;
    }
  },
  canScheduleExactAlarms: async (): Promise<boolean> => {
    try {
      return !!(await session.canScheduleExactAlarms());
    } catch {
      return true;
    }
  },
  isBatteryExempt: async (): Promise<boolean> => {
    try {
      return !!(await session.isBatteryExempt());
    } catch {
      return true;
    }
  },
  hasPostNotifications: async (): Promise<boolean> => {
    try {
      return !!(await session.hasPostNotifications());
    } catch {
      return true;
    }
  },
  requestPostNotifications: async (): Promise<boolean> => {
    try {
      return !!(await session.requestPostNotifications());
    } catch {
      return false;
    }
  },
  openUsageAccessSettings: () => session.openUsageAccessSettings().catch(() => {}),
  openAccessibilitySettings: () => session.openAccessibilitySettings().catch(() => {}),
  openAppInfo: () => session.openAppInfo().catch(() => {}),
  openNotificationAccessSettings: () =>
    session.openNotificationAccessSettings().catch(() => {}),
  openExactAlarmSettings: () => session.openExactAlarmSettings().catch(() => {}),
  openBatterySettings: () => session.openBatterySettings().catch(() => {}),
  openAutostartSettings: () => session.openAutostartSettings().catch(() => {}),
  getManufacturer: async (): Promise<string> => {
    try {
      return (await session.getManufacturer()) ?? '';
    } catch {
      return '';
    }
  },
  openNotificationSettings: () => session.openNotificationSettings().catch(() => {}),
  setSystemBars: (darkIcons: boolean) => {
    try {
      const r = session.setSystemBars(darkIcons);
      if (r && typeof r.catch === 'function') {
        r.catch(() => {});
      }
    } catch {
      // Cosmetic only.
    }
  },
};

// ---------- events ----------

export interface SessionEvents {
  onTick?: (s: SessionSnapshot) => void;
  onPhase?: (s: SessionSnapshot) => void;
  onComplete?: (info: {summary: string}) => void;
}

export function subscribeSessionEvents(evs: SessionEvents) {
  const subs = [
    DeviceEventEmitter.addListener('PhoneOffTick', s => evs.onTick?.(s)),
    DeviceEventEmitter.addListener('PhoneOffPhase', s => evs.onPhase?.(s)),
    DeviceEventEmitter.addListener('PhoneOffComplete', info =>
      evs.onComplete?.(info ?? {summary: ''}),
    ),
  ];
  return () => subs.forEach(s => s.remove());
}

// ---------- formatting ----------

export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function fmtDur(totalSec: number): string {
  const m = Math.round(totalSec / 60);
  if (m < 60) {
    return `${m} min`;
  }
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (rest === 0) {
    return h === 1 ? '1 hour' : `${h} hours`;
  }
  return `${h}h ${rest}m`;
}

export function fmtDurShort(totalSec: number): string {
  const m = Math.round(totalSec / 60);
  if (m < 60) {
    return `${m} MIN`;
  }
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `${h} HR` : `${h} HR ${rest}`;
}

/** "2:41 PM" style end-time for "until …" lines. */
export function fmtEndsAt(endsAtMs?: number): string {
  if (!endsAtMs) {
    return '';
  }
  return new Date(endsAtMs).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Build the native phase plan. Pomodoro = 4 focus rounds with breaks between. */
export function buildPlan(
  mode: 'single' | 'pomodoro',
  focusSec: number,
  breakSec: number,
  blocked: string[],
): PhaseDef[] {
  if (mode === 'single') {
    return [{type: 'focus', seconds: focusSec, apps: blocked}];
  }
  const phases: PhaseDef[] = [];
  for (let round = 0; round < 4; round++) {
    phases.push({type: 'focus', seconds: focusSec, apps: blocked});
    if (round < 3) {
      phases.push({type: 'break', seconds: breakSec, apps: []});
    }
  }
  return phases;
}
