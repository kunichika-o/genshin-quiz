import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { Character } from '../types.ts';
import { ELEMENTS } from '../lib/meta.ts';
import { formatTime, percent } from '../lib/format.ts';
import { loadBest } from '../lib/storage.ts';
import { canvasToBlob, drawResultCard } from '../lib/resultCard.ts';
import { Modal } from './Modal.tsx';

interface Props {
  open: boolean;
  onClose: () => void;
  characters: Character[];
  solved: Set<string>;
  status: 'playing' | 'gaveUp' | 'cleared';
  elapsedMs: number;
  hintCount: number;
  /** 回答の途中で図鑑を見たか */
  zukanUsed: boolean;
  isNewBest: boolean;
}

// ビルド時の事前描画（サーバー側）では location が無いので空にする
const pageUrl = () => (typeof location === 'undefined' ? '' : location.origin + location.pathname);

/** 画像をクリップボードにコピーできるか（X の投稿欄に貼り付けてもらうため） */
function canCopyImage(): boolean {
  if (typeof navigator === 'undefined' || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  const supports = (ClipboardItem as unknown as { supports?: (type: string) => boolean }).supports;
  return supports ? supports('image/png') : true;
}

export function ResultDialog({ open, onClose, characters, solved, status, elapsedMs: liveMs, hintCount, zukanUsed, isNewBest }: Props) {
  // 開いた時点のタイムで固定する（プレイ中に開いても毎秒描き直さない）
  const [elapsedMs, setElapsedMs] = useState(liveMs);
  useEffect(() => {
    if (open) setElapsedMs(liveMs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, status]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [notice, setNotice] = useState('');
  const count = solved.size;
  const total = characters.length;
  const best = open ? loadBest() : null;

  const shareText =
    `原神キャラ、何人言える？ → ${count}/${total}人 言えました！` +
    `（タイム ${formatTime(elapsedMs)}・ヒント${hintCount}回${zukanUsed ? '・図鑑あり' : ''}）`;

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    setNotice('');
    void drawResultCard(canvasRef.current, {
      characters,
      solved,
      revealed: status === 'gaveUp',
      elapsedMs,
      hintCount,
      zukanUsed,
      url: pageUrl(),
    });
  }, [open, characters, solved, status, elapsedMs, hintCount, zukanUsed]);

  async function saveImage() {
    if (!canvasRef.current) return;
    const blob = await canvasToBlob(canvasRef.current);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'genshin-quiz-result.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function shareImage() {
    if (!canvasRef.current) return;
    const blob = await canvasToBlob(canvasRef.current);
    const file = new File([blob], 'genshin-quiz-result.png', { type: 'image/png' });
    const data = { text: `${shareText}\n${pageUrl()}`, files: [file] };
    if (navigator.canShare?.(data)) {
      try {
        await navigator.share(data);
      } catch {
        // 共有をキャンセルした場合
      }
    } else {
      await saveImage();
      setNotice('この環境では画像の直接共有に対応していないため、画像を保存しました。');
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(`${shareText}\n${pageUrl()}`);
      setNotice('結果をコピーしました。');
    } catch {
      setNotice('コピーできませんでした。');
    }
  }

  const tweetUrl =
    'https://twitter.com/intent/tweet?' +
    new URLSearchParams({ text: shareText, url: pageUrl(), hashtags: '原神,原神クイズ' }).toString();

  // X のポスト画面にはリンクで画像を渡せないので、結果画像をコピーしてから開き、貼り付けてもらう
  async function postToX(e: ReactMouseEvent<HTMLAnchorElement>) {
    const canvas = canvasRef.current;
    if (!canvas || !canCopyImage()) return; // コピーできない環境では普通にリンクとして開く
    e.preventDefault();
    try {
      // Safari はクリックの処理中に write を呼ぶ必要があるので、画像は Promise のまま渡す
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasToBlob(canvas) })]);
      setNotice('結果画像をコピーしました。X の投稿欄に貼り付けてください（⌘V / Ctrl+V）。');
    } catch {
      setNotice('');
    }
    const w = window.open(tweetUrl, '_blank');
    if (w) w.opener = null;
    else setNotice('X を開けませんでした（ポップアップがブロックされた可能性があります）。');
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="result-title" className="result-dialog">
      <h2 id="result-title" className="result-title">
        {status === 'cleared' ? '全員正解！' : status === 'gaveUp' ? '結果' : '途中経過'}
      </h2>
      <p className="result-score">
        <strong>{count}</strong> / {total}人<span>（{percent(count, total)}%）</span>
      </p>
      <p className="result-meta">
        タイム {formatTime(elapsedMs)}　ヒント {hintCount}回{zukanUsed && '　図鑑あり'}
        {isNewBest && <span className="badge">自己ベスト更新</span>}
      </p>
      {best && !isNewBest && (
        <p className="result-best">
          自己ベスト: {best.solved}/{best.total}人・{formatTime(best.timeMs)}
        </p>
      )}

      <ul className="element-bars">
        {ELEMENTS.map((e) => {
          const list = characters.filter((c) => c.element === e.key);
          const n = list.filter((c) => solved.has(c.id)).length;
          return (
            <li key={e.key}>
              <span className="bar-label" style={{ color: e.color }}>
                {e.label}
              </span>
              <span className="bar">
                <span className="bar-fill" style={{ width: `${percent(n, list.length)}%`, background: e.color }} />
              </span>
              <span className="bar-num">
                {n}/{list.length}
              </span>
            </li>
          );
        })}
      </ul>

      <canvas ref={canvasRef} className="result-canvas" aria-label="結果カードの画像" />

      <div className="result-actions">
        <a className="btn primary" href={tweetUrl} target="_blank" rel="noopener noreferrer" onClick={postToX}>
          X でポスト
        </a>
        <button type="button" className="btn" onClick={shareImage}>
          画像で共有
        </button>
        <button type="button" className="btn" onClick={saveImage}>
          画像を保存
        </button>
        <button type="button" className="btn" onClick={copyText}>
          テキストをコピー
        </button>
      </div>
      {canCopyImage() && (
        <p className="note">「X でポスト」を押すと結果画像もコピーされます。投稿欄に貼り付けると画像付きで投稿できます。</p>
      )}
      <p className="note" aria-live="polite">
        {notice}
      </p>
    </Modal>
  );
}
