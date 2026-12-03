import type { Character } from '../types.ts';
import { elementOf } from './meta.ts';
import { formatTime, percent } from './format.ts';
import { SHOW_IMAGES } from '../config.ts';

export interface ResultCardInput {
  characters: Character[];
  solved: Set<string>;
  revealed: boolean;
  elapsedMs: number;
  hintCount: number;
  zukanUsed: boolean;
  url: string;
}

const W = 1200;
const H = 630;
const FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif';
const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    imageCache.set(src, p);
  }
  return p;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** 盤面全体が収まる最大のマス目サイズを求める */
function layout(n: number, areaW: number, areaH: number, gap: number) {
  let best = { cols: 1, size: 0 };
  for (let cols = 8; cols <= 32; cols++) {
    const rows = Math.ceil(n / cols);
    const size = Math.floor(Math.min((areaW - gap * (cols - 1)) / cols, (areaH - gap * (rows - 1)) / rows));
    if (size > best.size) best = { cols, size };
  }
  return best;
}

function drawInitial(ctx: CanvasRenderingContext2D, ch: string, x: number, y: number, size: number, color: string) {
  ctx.fillStyle = color;
  ctx.font = `700 ${Math.round(size * 0.42)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ch, x + size / 2, y + size / 2 + 1);
}

/** 描画の呼び出し番号。画像の読み込み待ちの間に新しい描画が始まったら、古い描画は捨てる */
let latestDraw = 0;

export async function drawResultCard(canvas: HTMLCanvasElement, input: ResultCardInput): Promise<void> {
  const { characters, solved, revealed, elapsedMs, hintCount, zukanUsed, url } = input;
  const drawId = ++latestDraw;
  const base = import.meta.env.BASE_URL;
  const images = SHOW_IMAGES
    ? await Promise.all(characters.map((c) => loadImage(base + c.image)))
    : characters.map(() => null);
  if (drawId !== latestDraw) return;

  // 幅を設定し直すとキャンバスの中身と描画設定（文字の揃え方など）が初期化される。
  // 画像を待ったあと、描き始める直前に行う
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // 背景
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1d2638');
  bg.addColorStop(1, '#10151f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(211,188,142,0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // 見出し
  ctx.fillStyle = '#d3bc8e';
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('TEYVAT ROLL CALL', 48, 66);
  ctx.fillStyle = '#ece5d8';
  ctx.font = `700 38px ${FONT}`;
  ctx.fillText('原神キャラ、何人言える？', 48, 112);

  const count = solved.size;
  const total = characters.length;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ece5d8';
  ctx.font = `700 56px ${FONT}`;
  ctx.fillText(`${count}`, W - 160, 104);
  ctx.font = `600 28px ${FONT}`;
  ctx.fillStyle = '#a9b1c2';
  ctx.fillText(`/ ${total}人`, W - 48, 104);
  ctx.font = `500 18px ${FONT}`;
  ctx.fillStyle = '#d3bc8e';
  ctx.fillText(
    `正解率 ${percent(count, total)}%　タイム ${formatTime(elapsedMs)}　ヒント ${hintCount}回${zukanUsed ? '　図鑑あり' : ''}`,
    W - 48,
    138,
  );
  ctx.textAlign = 'left';

  // 盤面
  const gap = 4;
  const area = { x: 48, y: 162, w: W - 96, h: H - 162 - 64 };
  const { cols, size } = layout(total, area.w, area.h, gap);
  const rows = Math.ceil(total / cols);
  const offsetX = area.x + (area.w - (cols * size + (cols - 1) * gap)) / 2;
  const offsetY = area.y + (area.h - (rows * size + (rows - 1) * gap)) / 2;

  characters.forEach((c, i) => {
    const x = offsetX + (i % cols) * (size + gap);
    const y = offsetY + Math.floor(i / cols) * (size + gap);
    const color = elementOf(c.element).color;
    const img = images[i];
    const isSolved = solved.has(c.id);

    ctx.save();
    roundRect(ctx, x, y, size, size, 6);
    ctx.clip();
    if (isSolved) {
      ctx.fillStyle = c.rarity === 5 ? '#8a5a33' : '#5a4a85';
      ctx.fillRect(x, y, size, size);
      if (img) ctx.drawImage(img, x, y, size, size);
      else drawInitial(ctx, c.name[0], x, y, size, '#f3ead8');
    } else if (revealed) {
      // ギブアップで判明したキャラは暗く・モノクロで描いて正解と区別する
      ctx.fillStyle = '#1f2738';
      ctx.fillRect(x, y, size, size);
      if (img) {
        ctx.filter = 'grayscale(1)';
        ctx.globalAlpha = 0.28;
        ctx.drawImage(img, x, y, size, size);
      } else {
        drawInitial(ctx, c.name[0], x, y, size, 'rgba(236,229,216,0.35)');
      }
    } else {
      ctx.fillStyle = '#26314a';
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9;
      ctx.font = `700 ${Math.round(size * 0.45)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', x + size / 2, y + size / 2 + 1);
    }
    ctx.restore();
    // 元素色の下線
    ctx.fillStyle = color;
    ctx.globalAlpha = isSolved ? 1 : 0.5;
    ctx.fillRect(x + 3, y + size - 3, size - 6, 3);
    ctx.globalAlpha = 1;
  });

  // フッター
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#7d8699';
  ctx.font = `400 14px ${FONT}`;
  ctx.fillText(`${SHOW_IMAGES ? '画像・' : ''}データ出典: HoYoWiki / © HoYoverse`, 48, H - 34);
  ctx.textAlign = 'right';
  ctx.fillText(url.replace(/^https?:\/\//, ''), W - 48, H - 34);
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('画像を作成できませんでした'))), 'image/png'),
  );
}
