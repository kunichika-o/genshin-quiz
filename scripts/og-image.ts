/**
 * SNS で URL を共有したときに表示されるプレビュー画像（OGP 画像 1200×630）を作る。
 *
 *   npm run og-image            デプロイ時に実行。下地にキャラアイコンを貼って public/og-image.png を作る
 *                               （SHOW_IMAGES=false のときやアイコンが無いときは「?」だけの下地をそのまま使う）
 *   npm run og-image -- --base  下地（文字と「?」マス。ゲームの画像は含まない）を assets/og-base.png に作る。
 *                               日本語フォントが必要なので手元の Mac で実行し、結果をコミットする
 */
import { access, copyFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { CharacterData } from '../src/types.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE_FILE = join(ROOT, 'assets/og-base.png');
const OUT_FILE = join(ROOT, 'public/og-image.png');
const DATA_FILE = join(ROOT, 'src/data/characters.json');

const W = 1200;
const H = 630;
// 盤面のマス目（下地とアイコン貼り付けで共通）
const COLS = 14;
const ROWS = 4;
const CELL = 64;
const GAP = 10;
const GRID_X = (W - (COLS * CELL + (COLS - 1) * GAP)) / 2;
const GRID_Y = 262;
const ELEMENT_COLORS = ['#e8674a', '#3f9de0', '#4dbf9f', '#a771df', '#86b83c', '#86cfe0', '#e0ad45'];
/** アイコンを見せるマス（それ以外は「?」のまま）。結果画像のように飛び飛びにする */
const REVEALED = new Set([0, 3, 5, 8, 12, 15, 16, 20, 23, 26, 29, 31, 34, 38, 40, 43, 45, 49, 52, 54]);

const cellPos = (i: number) => ({
  x: GRID_X + (i % COLS) * (CELL + GAP),
  y: GRID_Y + Math.floor(i / COLS) * (CELL + GAP),
});

const exists = (p: string) => access(p).then(() => true, () => false);

async function makeBase() {
  const FONT = "'Hiragino Kaku Gothic ProN','Hiragino Sans','Noto Sans CJK JP',sans-serif";
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => {
    const { x, y } = cellPos(i);
    const color = ELEMENT_COLORS[i % ELEMENT_COLORS.length];
    return `<rect x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="8" fill="#26314a"/>
      <rect x="${x + 4}" y="${y + CELL - 4}" width="${CELL - 8}" height="3" fill="${color}" opacity="0.6"/>
      <text x="${x + CELL / 2}" y="${y + CELL / 2 + 11}" font-family="Georgia,serif" font-size="30" font-weight="700" fill="${color}" text-anchor="middle">?</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1d2638"/><stop offset="1" stop-color="#10151f"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <rect x="16" y="16" width="${W - 32}" height="${H - 32}" fill="none" stroke="#d3bc8e" stroke-opacity="0.55" stroke-width="2"/>
    <text x="${W / 2}" y="92" font-family="${FONT}" font-size="20" font-weight="600" letter-spacing="8" fill="#d3bc8e" text-anchor="middle">TEYVAT ROLL CALL</text>
    <text x="${W / 2}" y="164" font-family="${FONT}" font-size="60" font-weight="700" fill="#ece5d8" text-anchor="middle">原神キャラ、何人言える？</text>
    <text x="${W / 2}" y="216" font-family="${FONT}" font-size="26" fill="#a9b1c2" text-anchor="middle">プレイアブルキャラの名前当てクイズ ／ ひらがな・英語名でもOK</text>
    ${cells}
    <text x="${W / 2}" y="${H - 38}" font-family="${FONT}" font-size="16" fill="#7d8699" text-anchor="middle">非公式ファンサイト ／ © HoYoverse</text>
  </svg>`;
  await mkdir(dirname(BASE_FILE), { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(BASE_FILE);
  console.log(`下地を作成: ${BASE_FILE}`);
}

/** 角丸の背景（レア度の色）＋アイコン */
async function iconTile(file: string, rarity: number): Promise<Buffer> {
  const mask = Buffer.from(`<svg width="${CELL}" height="${CELL}"><rect width="${CELL}" height="${CELL}" rx="8"/></svg>`);
  const bg = Buffer.from(
    `<svg width="${CELL}" height="${CELL}"><rect width="${CELL}" height="${CELL}" fill="${rarity === 5 ? '#8a5a33' : '#5a4a85'}"/></svg>`,
  );
  const icon = await sharp(file).resize(CELL, CELL).toBuffer();
  return sharp(bg)
    .composite([{ input: icon }, { input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function makeImage() {
  await mkdir(dirname(OUT_FILE), { recursive: true });
  const { characters } = JSON.parse(await readFile(DATA_FILE, 'utf8')) as CharacterData;
  // 実装順に並べて、まんべんなく選ぶ
  const sorted = [...characters].sort((a, b) => a.versionOrder - b.versionOrder || Number(a.id) - Number(b.id));
  const cells = [...REVEALED];
  const picks = cells.map((cell, k) => ({ cell, c: sorted[Math.floor((k * sorted.length) / cells.length)] }));
  const files = picks.map(({ c }) => join(ROOT, 'public', c.image));
  const haveIcons = (await Promise.all(files.map(exists))).every(Boolean);

  if (process.env.SHOW_IMAGES === 'false' || !haveIcons) {
    await copyFile(BASE_FILE, OUT_FILE);
    console.log(`プレビュー画像（画像なし版）を作成: ${OUT_FILE}`);
    return;
  }
  const layers = await Promise.all(
    picks.map(async ({ cell, c }, k) => ({ input: await iconTile(files[k], c.rarity), left: cellPos(cell).x, top: cellPos(cell).y })),
  );
  await sharp(BASE_FILE).composite(layers).png().toFile(OUT_FILE);
  console.log(`プレビュー画像を作成: ${OUT_FILE}`);
}

(process.argv.includes('--base') ? makeBase() : makeImage()).catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
