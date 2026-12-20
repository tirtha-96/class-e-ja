import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { load } from './data/store';
import './i18n';
import { watchAppearance } from './lib/appearance';
import './styles/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

void load().then(watchAppearance);

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
