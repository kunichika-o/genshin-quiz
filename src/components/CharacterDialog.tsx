import type { CSSProperties } from 'react';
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
}

export function CharacterDialog({ character: c, unveiled, usedHints, visible, canUseHints, onHint, onClose }: Props) {
  const el = c ? elementOf(c.element) : null;
  return (
    <Modal open={c !== null} onClose={onClose} labelledBy="character-dialog-title" className="character-dialog">
      {c && el && (
        <div style={{ '--el': el.color } as CSSProperties}>
          {unveiled ? (
            <>
              <div className="profile-head">
                <CharacterImage character={c} className={`profile-img rarity-${c.rarity}`} />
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
