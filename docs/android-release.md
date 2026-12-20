# Android release

## The folder name on Windows

Java reads `!/` in a path as "inside a JAR file". In a folder called `Class-e Ja!`, Android's unit tests cannot find the app's classes. Either rename the folder (for example `class-e-ja`, then run `npm install` again), or build through a drive letter:

```powershell
subst X: "E:\Class-e Ja!"
cd X:\apps\app\android
.\gradlew.bat testDebugUnitTest
subst X: /D   # when you are done
```

## 1. Create the signing key (once)

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Keep `upload.jks` **outside** the repository, with a copy somewhere safe. Then create `apps/app/android/keystore.properties`, which is git-ignored:

```properties
storeFile=C:/keys/upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Use Play App Signing (the default). If the upload key is lost, Google can then replace it.

## 2. Set the addresses

- `apps/app/.env`: `VITE_API_URL` (scan server) and `VITE_APP_ORIGIN` (web app). See `.env.example`.
- `apps/app/android/gradle.properties`: `appLinkHost=<domain of the web app>`, without `https://`.

Share links open in the app only after the domain confirms it. Put this in `apps/app/public/.well-known/assetlinks.json` and deploy the web app. The fingerprint is in Play Console under **App integrity → App signing**:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.classeja.app",
      "sha256_cert_fingerprints": ["AA:BB:..."]
    }
  }
]
```

## 3. Build

Raise `versionCode` in `apps/app/android/app/build.gradle` for every upload. Then, from the project folder:

```powershell
npm run build -w @class-e-ja/app
cd apps/app
npx cap sync android
cd android
.\gradlew.bat bundleRelease
```

The file to upload is `apps/app/android/app/build/outputs/bundle/release/app-release.aab`. Without `keystore.properties` it is built unsigned, and Play rejects it.

## 4. Test on a real phone

An emulator does not show how phone makers stop background apps. Try at least one Xiaomi, Oppo, Vivo or Realme phone:

- [ ] A class reminder arrives on time with the app closed and the screen off
- [ ] The first-class alarm rings, and stops when the notification is opened or dismissed
- [ ] Reminders still arrive after a restart, without opening the app
- [ ] Denying "Alarms & reminders" shows the banner, and reminders still come, perhaps late
- [ ] Vacation mode silences everything
- [ ] Both widgets show the right class and change when a class ends
- [ ] Scanning a QR code, sending a file and restoring a backup work
