import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { parseHash } from './ui/settings';

// 様式の案の比較(styleguide.md)。#style=a・b・c で配色と書体を切り替える。
const style = parseHash(window.location.hash).style;
if (style !== undefined) document.documentElement.dataset.style = style;

const rootElement = document.getElementById('root');
if (rootElement === null) {
  throw new Error('#root が見つからない');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
