import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './styles.css';

// #root には事前描画した初期画面が入っている（scripts/prerender.ts）。
// 保存済みの進捗や設定は人によって違うので、hydrate せずに描画し直す
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
