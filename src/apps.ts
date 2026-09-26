import type {InstalledApp} from './native';

/** Package/label fragments that usually mean "distracting". */
const SUGGESTED_HINTS = [
  'instagram',
  'facebook',
  'katana',
  'twitter',
  'xcorp',
  'tiktok',
  'musically',
  'snapchat',
  'youtube',
  'netflix',
  'reddit',
  'twitch',
  'discord',
  'pinterest',
  'primevideo',
  'hotstar',
  'jio',
  'spotify',
  'wynk',
  'telegram',
  'whatsapp',
];

export function isSuggested(app: InstalledApp): boolean {
  const hay = `${app.packageName} ${app.label}`.toLowerCase();
  return SUGGESTED_HINTS.some(h => hay.includes(h.trim().toLowerCase()));
}

export function sortApps(all: InstalledApp[]): {
  suggested: InstalledApp[];
  rest: InstalledApp[];
} {
  const byLabel = (a: InstalledApp, b: InstalledApp) =>
    a.label.localeCompare(b.label);
  const suggested = all.filter(isSuggested).sort(byLabel);
  const suggestedPkgs = new Set(suggested.map(a => a.packageName));
  const rest = all.filter(a => !suggestedPkgs.has(a.packageName)).sort(byLabel);
  return {suggested, rest};
}

/** "Instagram, TikTok + 2 more" style summary line. */
export function summarizeBlocked(
  blocked: string[],
  lookup: Map<string, string>,
  max = 3,
): string {
  if (blocked.length === 0) {
    return '';
  }
  const names = blocked.map(p => lookup.get(p) ?? p);
  if (names.length <= max) {
    return names.join(' · ');
  }
  return `${names.slice(0, max).join(' · ')} +${names.length - max} more`;
}
