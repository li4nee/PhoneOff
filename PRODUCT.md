# Product

<!-- impeccable:product-schema 1 -->

## Platform

android

## Users
People who want their phone out of reach for a fixed window. Two groups, equally important: students and deep-work people starting a study or work block, and anyone trying to break a scrolling habit. They open the app at the moment they decide to stop being interrupted, pick a duration and the distracting apps, and put the phone down.

## Product Purpose
Phone Off is a focus timer and app blocker. Pick a duration, pick the apps that are the problem, tap START. Blocked apps stay closed while a large mono countdown runs. When the session ends the phone is theirs again. Success is a finished session with the blocked apps left alone.

## Positioning
- Single purpose: duration, apps, START. No feeds, streaks, social layer or gamification.
- No account, no tracking, no cloud, no ads. Local-first and works offline; the app declares no INTERNET permission.
- Honest about limits: Android has no perfect app-blocking API, so the app layers what exists and says so when a permission is missing instead of faking enforcement.
- Design quality is part of the product: minimal, premium, editorial.

## Operating Context
- Android (React Native + TypeScript, small Kotlin native modules). The `ios/` folder is RN scaffold only; blocking is Android-specific.
- Blocking layers: accessibility service (`PhoneOffBlockerService`) detects a blocked app opening during a focus phase and covers the screen with an overlay; notification listener (`PhoneOffNotifierService`) clears blocked apps' notifications during focus; foreground timer service owns the countdown; exact-alarm backup completes the session if the process is killed; boot receiver resumes or closes a session after restart.
- Session modes: Single, or Pomodoro (4 focus rounds with breaks between). Durations 25 / 50 / 90 / 2hr / custom.
- Screens: Onboarding (3), Home, App picker, Active session, Complete, Settings, Permissions, Blocking help.
- Aggressive OEM power management (e.g. Xiaomi) can kill the accessibility service; the app must not pretend a dead blocker is working.
- Distribution: Google Play (checklist in `store/CHECKLIST.md`); landing page and privacy policy in `docs/`.

## Capabilities and Constraints
- All permissions are optional and explained in-app: Accessibility, Notification access, Notifications, Exact alarms. Accessibility requires a prominent disclosure and consent before its settings open (Play policy).
- The accessibility service never reads text, passwords or screen content (`canRetrieveWindowContent=false`, window-state events only).
- Missing permission: the timer keeps working and the app says what is not being enforced.
- Blocked-app notifications are cancelled after they post; a system banner can still flash briefly, and this cannot be prevented without Do Not Disturb.
- Theme: System / Light / Dark.

## Brand Commitments
- Name: Phone Off. Tagline: "Choose your time. Leave your phone alone."
- Voice: calm, plain, direct; honest over reassuring.
- Existing identity in code: dark editorial UI, Space Mono / Space Grotesk / Inter, single green accent. Recorded here as fact, not as a directive; DESIGN.md owns visual detail.

## Evidence on Hand
- Real app screenshots: `docs/img/`, `store/graphics/`.
- Store listing text (`store/listing/en-US/`), Play Console answers (`store/PLAY_CONSOLE_ANSWERS.md`), icon and feature graphic.
- No testimonials, ratings, user counts or benchmarks exist yet. Do not fabricate any.

## Product Principles
1. One job, done quietly: every added feature must serve starting or finishing a focus session.
2. Never fake enforcement: state what is and is not working.
3. Privacy is structural, not promised: no account, no network, no ads.
4. The countdown is the hero; everything else recedes.
5. Blocking should feel calm, not punishing.
