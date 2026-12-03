import { useEffect, useRef, type CSSProperties } from 'react';
import type { Character } from '../types.ts';
import { HINTS, elementOf, type HintKey } from '../lib/meta.ts';
import { versionLabel } from '../lib/version.ts';
import { Modal } from './Modal.tsx';
import { CharacterImage } from './CharacterImage.tsx';

interface Props {
  character: Character | null;
  /** 正解済み、またはギブアップ後で名前を見せてよいか */
  unveiled: boolean;
  usedHints: HintKey[];
  /** 並びやマスの表示で最初から見えている情報（ヒントとして数えない） */
  visible: Set<HintKey>;
  canUseHints: boolean;
  onHint: (id: string, key: HintKey) => void;
  onClose: () => void;
  /** 図鑑モードで前後のキャラに移動する（矢印キー・ボタン・スワイプ） */
  nav?: {
    index: number;
    total: number;
    prev: Character;
    next: Character;
    go: (c: Character) => void;
  };
}

export function CharacterDialog({ character: c, unveiled, usedHints, visible, canUseHints, onHint, onClose, nav }: Props) {
  const el = c ? elementOf(c.element) : null;
  const navRef = useRef(nav);
  navRef.current = nav;

  // ← → キーで前後のキャラへ
  useEffect(() => {
    if (!c) return;
    const onKey = (e: KeyboardEvent) => {
      const n = navRef.current;
      if (!n || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        n.go(n.prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        n.go(n.next);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [c]);

  // 次・前のキャラの画像を先に読み込んで、切り替えをなめらかにする
  useEffect(() => {
    if (!nav) return;
    for (const n of [nav.prev, nav.next]) new Image().src = import.meta.env.BASE_URL + n.image;
  }, [nav?.prev, nav?.next]); // eslint-disable-line react-hooks/exhaustive-deps

  // スマホ: 左右にスワイプして前後のキャラへ
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || !nav) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) nav.go(dx < 0 ? nav.next : nav.prev);
  };

  return (
    <Modal open={c !== null} onClose={onClose} labelledBy="character-dialog-title" className="character-dialog">
      {c && el && (
        <div style={{ '--el': el.color } as CSSProperties} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {unveiled ? (
            <>
              <div className="profile-head">
                <CharacterImage key={c.id} character={c} className={`profile-img rarity-${c.rarity}`} />
                <div>
                  <p className="profile-element">
                    <span className="el-dot" /> {el.label}元素 ・ {'★'.repeat(c.rarity)}
                  </p>
                  <h2 id="character-dialog-title" className="profile-name">
                    {c.name}
                  </h2>
                  <p className="profile-en">
                    {c.readings[0] && <>{c.readings[0]} ／ </>}
                    {c.nameEn}
                  </p>
                </div>
              </div>
              <dl className="profile-list">
                <dt>武器種</dt>
                <dd>{c.weapon}</dd>
                <dt>地域</dt>
                <dd>{c.region || '—'}</dd>
                <dt>所属</dt>
                <dd>{c.affiliation || '—'}</dd>
                <dt>誕生日</dt>
                <dd>{c.birthday || '—'}</dd>
                <dt>声優</dt>
                <dd>{c.cv || '—'}</dd>
                <dt>実装</dt>
                <dd>
                  {versionLabel(c.version)}
                  {c.releaseDate && <>（{c.releaseDate.replaceAll('-', '/')}）</>}
                </dd>
              </dl>
              <a
                className="profile-link"
                href={`https://wiki.hoyolab.com/pc/genshin/entry/${c.id}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                HoYoWiki で詳しく見る ↗
              </a>
              {nav && (
                <nav className="profile-nav" aria-label="キャラクターの移動">
                  {/* 広い画面ではモーダルの外の左右に浮かせ、狭い画面ではここ（下段）に並べる */}
                  {(['prev', 'next'] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      className={`nav-btn nav-${dir}`}
                      onClick={() => nav.go(nav[dir])}
                      aria-label={`${dir === 'prev' ? '前' : '次'}のキャラ: ${nav[dir].name}`}
                    >
                      <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                        <path
                          d={dir === 'prev' ? 'M10 3L5 8l5 5' : 'M6 3l5 5-5 5'}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>
                  ))}
                  <span className="nav-pos">
                    {nav.index + 1} / {nav.total}
                    <span className="nav-hint">← → キーでも移動できます</span>
                  </span>
                </nav>
              )}
            </>
          ) : (
            <>
              <p className="profile-element">
                {/* 見えている情報だけを出す（「なし」モードなどで答えに近づきすぎないように） */}
                {[
                  visible.has('element') && (
                    <span key="el">
                      <span className="el-dot" /> {el.label}元素
                    </span>
                  ),
                  visible.has('rarity') && <span key="r">{'★'.repeat(c.rarity)}</span>,
                  visible.has('weapon') && <span key="w">{c.weapon}</span>,
                  visible.has('region') && <span key="g">{c.region || 'その他'}</span>,
                ]
                  .filter(Boolean)
                  .flatMap((node, i) => (i === 0 ? [node] : [' ・ ', node]))}
              </p>
              <h2 id="character-dialog-title" className="hint-title">
                このキャラクターのヒント
              </h2>
              <ul className="hint-list">
                {HINTS.filter((h) => !visible.has(h.key)).map((h) => {
                  const opened = usedHints.includes(h.key);
                  return (
                    <li key={h.key} className={opened ? 'opened' : undefined}>
                      <span className="hint-label">{h.label}</span>
                      {opened ? (
                        <span className="hint-value">{h.value(c)}</span>
                      ) : (
                        <button type="button" disabled={!canUseHints} onClick={() => onHint(c.id, h.key)}>
                          ヒントを開く
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="note">開いたヒントの数は結果に記録されます。</p>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
