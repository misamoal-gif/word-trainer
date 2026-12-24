# Word Trainer for Android and iPhone

The same app as on the site, with every word, recording and translation inside, so it works without internet.
Built with [Capacitor](https://capacitorjs.com) from the files in the repository root. Needs Node 24, Java 21 and the Android SDK.

    npm ci
    npm run sync          # repository root -> www -> android and ios projects
    npm test              # checks www in a desktop browser with a simulated phone (needs Playwright)
    cd android && ./gradlew bundleRelease

- `src/native.js`: what the phone gives the page (voices, microphone, sharing, reminder, Back button, Google sign-in).
- `src/fb-entry.js`: accounts and sync, the same code as the site's `fb.js` plus the phone's Google sign-in.
- `scripts/build-www.mjs`: builds `www`; the few edits of `index.html` are listed there.
- Signing: `android/keystore.properties` and the key are never committed. `WT_KEYSTORE_PROPERTIES` can point to them.
- Version: `versionCode` and `versionName` in `android/app/build.gradle`; every upload to Google Play needs a higher `versionCode`.
- The workflows `App Android` and `App iPhone` start the app on a virtual Android (in airplane mode) and a virtual iPhone.

Google sign-in works only after the app is registered in the Firebase project: package `com.misamoal.wordtrainer` with the
SHA-1 of the Google Play signing certificate and of the upload key.

On the iPhone the Google button is hidden for now: it needs an iOS client id, and the App Store then also asks for an
equal private sign-in such as Sign in with Apple. Both need an Apple developer account. Email sign-in works.
