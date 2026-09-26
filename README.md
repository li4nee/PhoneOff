# Phone Off

**Focus timer & app blocker.** Choose your time. Leave your phone alone.

A minimal, premium, single-purpose utility: pick a duration, pick the distracting
apps, tap START. The apps stay closed while a huge mono countdown watches the
time pass. When it's over, your phone is yours again.

- No account. No tracking. No cloud. No ads. Your data stays on your phone.
- Local-first, works offline, minimal permissions.
- React Native (TypeScript) + small Kotlin native modules for the timer,
  notifications, and app blocking.

## Product

- **Home** — editorial countdown hero, duration typography (25 / 50 / 90 / 2hr /
  custom), Single or Pomodoro mode, blocked-app summary, one START button.
- **App picker** — installed apps with icons, "Often the problem" suggestions,
  search, multi-select.
- **Active session** — full-screen countdown, thin progress line, session ruler
  with start/end times, blocked-apps line, break phases in Pomodoro mode.
- **Complete** — sunrise mark, total time, summary, Start again.
- **Settings** — focus/break lengths, blocked apps, sound, vibration,
  System/Light/Dark theme, permission shortcuts, about.
- **Onboarding** — 3 screens: what it is, why permissions exist, pick apps.

## How blocking works (honestly)

Android offers no perfect app-blocking API, so Phone Off layers what's available:

1. **Accessibility service** (`PhoneOffBlockerService`) — notices a blocked app
   opening during focus, steps back out, and covers the screen with a calm
   overlay. It never reads text, passwords, or screen content
   (`canRetrieveWindowContent=false`, window-state events only).
2. **Foreground timer service** (`FocusSessionService`) — owns the countdown,
   ongoing notification, Pomodoro phase plan, and completion alarm.
3. **Exact-alarm backup** (`SessionAlarmReceiver`) — completes the session even
   if the process is killed. **Boot receiver** resumes or closes honestly.
4. **Usage-stats fallback** — if the blocker is off, a quiet nudge notification
   appears instead of pretending to enforce.

If a permission is missing, the app says so and keeps the timer working.

## Permissions (all optional, all explained in-app)

| Permission | Why |
|---|---|
| Accessibility (`BIND_ACCESSIBILITY_SERVICE`) | Notice blocked apps opening |
| Usage access (`PACKAGE_USAGE_STATS`) | List installed apps, fallback nudges |
| Notifications (`POST_NOTIFICATIONS`) | Session progress + finished alarm |
| Exact alarms (`SCHEDULE_EXACT_ALARM`) | Finish on time if the app is killed |
| Battery exemption | Survive aggressive power saving |
| Boot completed | Resume/close session after restart |
| Vibrate / Wake lock | Haptics, reliable timing |

## Project layout

```
App.tsx                    navigation shell, theme + prefs providers, boot gate
src/
  theme.tsx                palettes (zenith dark / dune light), fonts
  store.tsx                AsyncStorage prefs (durations, blocked apps, settings)
  native.ts                bridge wrappers, session events, formatting, plan builder
  apps.ts                  distracting-app heuristics, list sorting
  components/              ui.tsx (Screen, buttons, eyebrows), timer.tsx, applist.tsx
  screens/                 Onboarding, Home, AppPicker, Active, Complete, Settings
android/app/src/main/
  java/com/phoneoff/
    session/               SessionStore, FocusSessionService, Notify,
                           SessionAlarmReceiver, BootReceiver
    blocker/               PhoneOffBlockerService (accessibility + overlay)
    bridge/                PhoneOffPackage, SessionModule, AppsModule
  res/                     icon, splash, accessibility config, styles
assets/
  img/                     ambient photography + readability scrims
  (fonts in android/app/src/main/assets/fonts/)
```

## Build & run

Requirements: Node 22+, JDK 17+, Android SDK (platform 36, build-tools 37).

```bash
npm install
# phone connected with USB debugging:
npx react-native run-android
# or APK directly:
cd android && ./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

`android/local.properties` must point at your SDK (`sdk.dir=/path/to/Android/Sdk`).

## Credits

- Ambient photography (bundled, free to use via Unsplash/Picsum):
  - Night aurora by **Vashishtha Jogi** (`picsum id 1022`)
  - Snow mountains by **Marcelo Quinan** (`picsum id 1038`)
- Fonts (all SIL Open Font License): **Space Mono**, **Inter**,
  **Space Grotesk** via Google Fonts.
- Visual philosophy inspired by [timedrift.live](https://www.timedrift.live/) —
  time as typography, mono digits, quiet surfaces. All artwork, code, and
  branding here are original.

## Privacy

Everything lives in `AsyncStorage` + `SharedPreferences` on the device. No
network calls, no analytics SDKs, no accounts. The `INTERNET` permission is
the React Native template default and is unused by the app.
