# Word Trainer for Android and iPhone

The same app as on the site, with every word and translation inside. The recordings and pictures of English,
Russian and Ukrainian are inside too; those of another language are downloaded once (15-20 MB), when the person picks it to learn.
Built with [Capacitor](https://capacitorjs.com) from the files in the repository root. Needs Node 24, Java 21 and the Android SDK.

    npm ci
    npm run sync          # repository root -> www -> android and ios projects
    npm test              # checks www in a desktop browser with a simulated phone (needs Playwright)
    cd android && ./gradlew bundleRelease

- `src/native.js`: what the phone gives the page (voices, microphone, sharing, reminder, Back button, Google sign-in).
- `src/packs.js`, `scripts/packs.mjs`: the languages that are downloaded. They come from `packs/` on the site, so that folder must
  be published before an app that needs it. After recordings or pictures change, run `node scripts/packs.mjs` and commit `packs/`.
- `src/fb-entry.js`: accounts and sync, the same code as the site's `fb.js` plus the phone's Google sign-in.
- `scripts/build-www.mjs`: builds `www`; the few edits of `index.html` are listed there.
- Signing: `android/keystore.properties` and the key are never committed. `WT_KEYSTORE_PROPERTIES` can point to them.
- Version: `versionCode` and `versionName` in `android/app/build.gradle`; every upload to Google Play needs a higher `versionCode`.
- The workflows `App Android` and `App iPhone` start the app on a virtual Android (with internet, then in airplane mode) and a virtual iPhone.

Google sign-in works only after the app is registered in the Firebase project: package `com.misamoal.wordtrainer` with the
SHA-1 of the Google Play signing certificate and of the upload key.

On the iPhone the Google button is hidden for now: it needs an iOS client id, and the App Store then also asks for an
equal private sign-in such as Sign in with Apple. Both need an Apple developer account. Email sign-in works.
