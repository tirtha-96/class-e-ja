import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { load } from './data/store';
import './i18n';
import { watchAppearance } from './lib/appearance';
import { watchInstall } from './lib/install';
import { startNativeApp } from './native/app';
import { startNativeSync } from './native/sync';
import { startUpdateChecks } from './native/update';
import { startQueue } from './scan/queue';
import './styles/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

void load().then(() => {
  watchAppearance();
  startNativeSync();
  void startQueue();
  startUpdateChecks();
});
startNativeApp();
watchInstall();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
