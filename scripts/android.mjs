// Builds the web app, copies it into the Android project and runs it on a device or emulator.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const appDir = join(root, 'apps', 'app');

const defaultSdk = {
  win32: join(process.env.LOCALAPPDATA ?? homedir(), 'Android', 'Sdk'),
  darwin: join(homedir(), 'Library', 'Android', 'sdk'),
}[process.platform];
const sdk = process.env.ANDROID_HOME ?? defaultSdk;

const problems = [];
if (!existsSync(join(appDir, 'android'))) {
  problems.push('The Android project does not exist yet. It is added in milestone M3.');
}
if (!sdk || !existsSync(sdk)) {
  problems.push('Android SDK not found. Install Android Studio, or set ANDROID_HOME.');
}
if (!process.env.JAVA_HOME) {
  problems.push('JAVA_HOME is not set. Point it at the JDK bundled with Android Studio.');
}
if (problems.length > 0) {
  console.error(`Cannot run on Android yet:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}

function run(command, cwd) {
  const { status } = spawnSync(command, {
    cwd,
    shell: true,
    stdio: 'inherit',
    env: { ...process.env, ANDROID_HOME: sdk },
  });
  if (status !== 0) process.exit(status ?? 1);
}

run('npm run build', appDir);
run('npx cap sync android', appDir);
run('npx cap run android', appDir);
