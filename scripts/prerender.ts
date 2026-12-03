/**
 * 初期画面を HTML として dist/index.html に書き出す（vite build のあとに実行）。
 * 検索エンジンや JavaScript が動く前の表示でも、見出し・説明・マスが見えるようにする。
 * ブラウザでは main.tsx がこの HTML を置き換えて描画し直す（保存済みの進捗はそこで反映される）。
 */
import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HTML_FILE = join(ROOT, 'dist/index.html');
const SSR_DIR = join(ROOT, 'dist-ssr');

const { render } = (await import(pathToFileURL(join(SSR_DIR, 'entry-server.js')).href)) as { render: () => string };
const html = await readFile(HTML_FILE, 'utf8');
const placeholder = '<div id="root"></div>';
if (!html.includes(placeholder)) throw new Error('dist/index.html に <div id="root"></div> が見つかりません');
await writeFile(HTML_FILE, html.replace(placeholder, `<div id="root">${render()}</div>`));
await rm(SSR_DIR, { recursive: true, force: true });
console.log('初期画面を dist/index.html に書き出しました');
