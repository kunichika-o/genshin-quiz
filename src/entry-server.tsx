/**
 * ビルド時の事前描画用。初期画面（進捗なし・初期設定）を HTML 文字列にする。
 * scripts/prerender.ts から使い、dist/index.html に埋め込む。
 */
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App.tsx';

export function render(): string {
  return renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
