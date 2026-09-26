# Play Console answers (copy/paste)

Everything below matches the released build (`versionCode 1`, `1.0.0`). Fill the two `{{…}}` placeholders in `docs/` before publishing the privacy page.

## App content

| Field | Answer |
|---|---|
| App name | Phone Off: Focus & App Blocker |
| Default language | English (United States) |
| App or game | App |
| Free or paid | Free |
| Category | Productivity |
| Tags (pick up to 5) | Productivity, Time management, Timer, Digital wellbeing, Study |
| Contains ads | No |
| Target audience | 13+ (not designed for children) |
| Government app | No |
| Financial features | None |
| Health features | None |
| News app | No |
| Contact email | (yours) |
| Privacy policy URL | (where you host `docs/privacy.html`) |

## Data safety form

- Does the app collect or share any of the required user data types? **No.**
- Is all user data encrypted in transit? **Not applicable (no data is transmitted; the app has no internet permission).**
- Do you provide a way for users to request data deletion? **Not applicable (no data is collected; settings live only on the device and are removed when the app is uninstalled).**

## Content rating (IARC questionnaire)

Category: **Utility, Productivity, Communication or Other**. Answer **No** to violence, sexual content, profanity, controlled substances, gambling, user-generated content, location sharing and purchases. Expected rating: Everyone / PEGI 3.

## Accessibility API declaration (required)

*Is Accessibility your app's core functionality?* **Yes.** App blocking is the app's core function.

*Describe why the app uses the Accessibility API (max 250 chars):*

> Phone Off is a focus timer. Its Accessibility service detects when an app the user chose to block is opened during a focus session, and takes the user back out. It reads only the package name of the foreground app, never screen content or text.

*Permissions guide:* Settings, then Permissions lists every permission with why, what it does, what it never does, and a button (also documented in `docs/guide.html`, section 9).

*Prominent disclosure:* shown in-app before the user is sent to Android settings (Blocking help screen: "What this access does" with an "Agree and open settings" button). Also described in the store listing.

*Video for review (30-60 s):* record the phone screen: open Phone Off, tap Blocking, read the disclosure, tap "Agree and open settings", enable "Phone Off blocker" in Accessibility, start a session with an app selected, open that app and show Phone Off stepping back out. Upload to YouTube as unlisted.

Service config (`blocker_service_config.xml`): `typeWindowStateChanged` only, `canRetrieveWindowContent="false"`, not declared as an accessibility tool.

## Foreground service declaration

- Type: **specialUse**, subtype `focus_timer_countdown`.
- Why: keeps the focus countdown and its ongoing notification alive while the screen is off, and ends the session on time. The user starts and can end it at any time.
- Video: start a session, lock the screen, show the ongoing notification, let it finish.

## Exact alarm declaration

- Permission: `USE_EXACT_ALARM` (Android 13+), `SCHEDULE_EXACT_ALARM` up to Android 12L.
- Core functionality: a **timer** app. The session-end alarm must fire at the chosen time.

## Notification access (NotificationListenerService)

- Optional feature, off by default. Used only to hide notifications from apps the user chose to block during a focus session (`cancelNotification` by package name). Notification contents are never read, stored or sent anywhere.

## Permissions in the manifest (and why)

| Permission | Why |
|---|---|
| VIBRATE | Haptic feedback and end-of-session vibration |
| WAKE_LOCK | Keep the countdown accurate with the screen off |
| FOREGROUND_SERVICE, FOREGROUND_SERVICE_SPECIAL_USE | The running session |
| POST_NOTIFICATIONS | Ongoing session notification and the finished alert |
| USE_EXACT_ALARM, SCHEDULE_EXACT_ALARM (max SDK 32) | End-of-session alarm |
| RECEIVE_BOOT_COMPLETED | Resume or close an interrupted session honestly after a reboot |

Not requested: INTERNET, QUERY_ALL_PACKAGES, PACKAGE_USAGE_STATS, USE_FULL_SCREEN_INTENT, REQUEST_IGNORE_BATTERY_OPTIMIZATIONS.

## Store listing assets

- Icon: `store/graphics/icon-512.png`
- Feature graphic: `store/graphics/feature-graphic-1024x500.png`
- Phone screenshots: `store/graphics/screenshots/` (2 to 8, 9:16)
- Text: `store/listing/en-US/`
