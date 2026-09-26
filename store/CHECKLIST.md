# Play Store launch checklist

## Done in the repo
- [x] Release build signs with `android/app/phoneoff-release.keystore` (passwords come from `~/.gradle/gradle.properties`). Bundle: `android/app/build/outputs/bundle/release/app-release.aab` (rebuild: `cd android && ./gradlew bundleRelease`).
- [x] `versionCode 1`, `versionName 1.0.0`, target SDK 36, R8 minify and resource shrink on.
- [x] Permissions cut to what the app uses. No INTERNET, no usage access, no full-screen intent, no battery-exemption request, no QUERY_ALL_PACKAGES.
- [x] Foreground service declares its special-use subtype. Exact alarm uses `USE_EXACT_ALARM` (timer app).
- [x] In-app prominent disclosure and consent before the Accessibility setting opens.
- [x] Listing text within limits: `store/listing/en-US/`.
- [x] Console answers, declarations and data-safety: `store/PLAY_CONSOLE_ANSWERS.md`.
- [x] Icon 512 and feature graphic: `store/graphics/`.
- [x] Landing page, privacy policy, robots, sitemap with schema.org data: `docs/`.

## You must do (I can't)
1. **Back up the keystore now.** Copy `android/app/phoneoff-release.keystore` and the two `PHONEOFF_*` lines from `~/.gradle/gradle.properties` to a password manager. Enrol in Play App Signing when asked (recommended: Google holds the app signing key, this becomes your upload key).
2. **Confirm `com.phoneoff` is free.** The application ID is permanent. Play rejects it if another app owns it. Creating the app in the Console and uploading the bundle tells you at once. If taken, tell me and I will rename the package.
3. **Test the release build on a phone** (debug and release are signed differently, so uninstall first):
   `adb uninstall com.phoneoff && adb install android/app/build/outputs/apk/release/app-release.apk`
   Walk through onboarding, enable the Accessibility service via the new disclosure, run a short session with an app blocked, lock the screen, let it finish.
4. **Fill two placeholders** before hosting `docs/`: `{{CONTACT_EMAIL}}` in `docs/privacy.html`, and `{{SITE_URL}}` in `docs/index.html`, `docs/robots.txt`, `docs/sitemap.xml`. Host `docs/` (GitHub Pages works). Put the privacy URL in the Console.
5. **Real screenshots.** Unlock the phone, keep the screen on, then capture (each with the app open on that screen; blocked apps chosen for Home):
   `adb exec-out screencap -p > store/raw/home.png` (also `apppicker`, `blocking`, `settings`; `complete.png` already exists), then `python3 store/make_screenshots.py`. Upload 4 to 5 from `store/graphics/screenshots/`.
6. **Record the two review videos** described in `PLAY_CONSOLE_ANSWERS.md` (Accessibility, foreground service).
7. **New personal developer accounts** must run a closed test with 12 testers for 14 days before production access. Start it today.

## ASO after launch (what moves Google Play ranking)
- Ratings and reviews: ask happy users; reply to reviews.
- Keep crash rate and ANR rate low in Android vitals.
- Update the listing text with real search terms from the Console's Store listing acquisition report.
- Add localized listings (each language is indexed separately). Send me the languages and I will translate the text files.
- Publish `docs/` and link it from the listing's website field.
