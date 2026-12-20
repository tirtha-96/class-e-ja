# Class-e Ja!

A free, offline-first class routine app for students in Bangladesh. Bangla-first, no ads, no account.

| Folder          | What it is                                         |
| --------------- | -------------------------------------------------- |
| `apps/app`      | The app: React PWA, also packaged for Android      |
| `apps/web`      | Landing page (Astro)                               |
| `workers/api`   | Cloudflare Worker for AI routine scanning          |
| `packages/core` | Shared logic in pure TypeScript, no UI or platform |

Goals, rules and milestones are in [CLAUDE.md](CLAUDE.md).

## Use it

- In the browser: <https://class-e-ja-app.class-e-ja-api.workers.dev>
- About the app: <https://class-e-ja.class-e-ja-api.workers.dev>

## Download

Get the Android app from [Releases](https://github.com/tirtha-96/class-e-ja/releases): open the newest version on your phone and tap the `.apk` file. Android 8 or newer.

## Setup

You need **Node.js 24.16 or newer** and **Git**. Node 22 will not work: `npm install` stops with an `EBADENGINE` error.

### Windows

```powershell
winget install OpenJS.NodeJS.LTS
winget install Git.Git
```

### macOS

```sh
brew install node@24 git
brew link --overwrite node@24
```

### Both

Open a new terminal, check that `node -v` prints 24.16 or newer, then run this in the project folder:

```sh
npm install
npm run dev
```

Open <http://localhost:5173>.

## Commands

| Command                 | What it does                                                       |
| ----------------------- | ------------------------------------------------------------------ |
| `npm run dev`           | App at <http://localhost:5173>                                     |
| `npm run dev:web`       | Landing page at <http://localhost:4321>                            |
| `npm run dev:api`       | Worker at <http://localhost:8787>                                  |
| `npm test`              | All unit tests                                                     |
| `npm run test:coverage` | Core tests; fails below 100% coverage                              |
| `npm run test:e2e`      | Browser smoke tests against production builds                      |
| `npm run typecheck`     | TypeScript checks in every package                                 |
| `npm run lint`          | ESLint                                                             |
| `npm run format`        | Format everything with Prettier                                    |
| `npm run build`         | Production builds of the app, landing page and Worker              |
| `npm run check`         | Format check, lint, typecheck, tests, coverage and build, in order |
| `npm run android`       | Build and run on an Android device or emulator                     |

The browser tests need a one-time download: `npx playwright install chromium`.

If you rename or move the project folder, run `npm install` again: it links the packages by their full path.

## Android

You need [Android Studio](https://developer.android.com/studio), which includes the Android SDK and a suitable JDK. Then set `JAVA_HOME` to that JDK:

```powershell
# Windows (open a new terminal afterwards)
setx JAVA_HOME "C:\Program Files\Android\Android Studio\jbr"
```

```sh
# macOS (add to ~/.zshrc)
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
```

If the SDK is not in Android Studio's default location, set `ANDROID_HOME` too.

Unit tests need a folder name without `!`: see [docs/android-release.md](docs/android-release.md).

## Scanning on your own computer

1. Copy `workers/api/.dev.vars.example` to `workers/api/.dev.vars` and add a Gemini key.
2. Run `npm run dev:api` and `npm run dev` in two terminals.

## Publishing

- [Deploy the server and websites](docs/deploy.md)
- [Build the Android release](docs/android-release.md)
- [Google Play checklist](docs/play-store.md)

## Secrets

Never commit secrets. For local Worker development, copy `workers/api/.dev.vars.example` to `workers/api/.dev.vars`, which is git-ignored. Values in `apps/*/.env` are public: they end up in the app and the website.
