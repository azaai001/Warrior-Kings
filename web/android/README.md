# Warrior Kings for Android

A small app that opens https://beninwarriorkings.com full screen and sideways, using Chrome on the phone (a Trusted Web Activity).
The game itself stays on the website, so new versions of the game reach players without a new app.

## Build

Needs Java 21 or newer and the Android SDK (`ANDROID_HOME`, with platform 36 and build tools 36).

```bash
./gradlew assembleRelease bundleRelease
```

- `app/build/outputs/apk/release/app-release.apk` installs straight onto a phone.
- `app/build/outputs/bundle/release/app-release.aab` is what Google Play takes. Raise `versionCode` in `app/build.gradle` for every upload.

## Signing key

Read from `~/warrior-kings-signing/` (or the `key.properties` that `WARRIOR_KEYS` names). Never commit it, and keep a copy
somewhere safe: phones refuse an update that is signed with a different key.

## Hiding the address bar

The bar goes away only when the website vouches for the app, in `web/public/.well-known/assetlinks.json`. That file lists the
SHA-256 fingerprint of the key. Google Play signs the app again with its own key, so after the first upload add that fingerprint
too (Play Console, App signing) and deploy the site.
