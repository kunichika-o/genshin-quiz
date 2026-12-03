import { memo, type CSSProperties } from 'react';
import type { Character } from '../types.ts';
import { elementOf, type Group, type SubHint } from '../lib/meta.ts';
import { CharacterImage } from './CharacterImage.tsx';

interface Props {
  groups: Group[];
  solved: Set<string>;
  revealed: boolean;
  hints: Record<string, string[]>;
  unsolvedOnly: boolean;
  flashIds: Set<string>;
  /** 少人数のグループを横に並べて詰める（所属別で使う） */
  compact?: boolean;
  /** 「?」のマスに表示するヒント */
  sub: SubHint;
  /** 図鑑モード: 全キャラを表示し、小分けがあれば分けて並べる */
  revealAll?: boolean;
  onSelect: (c: Character) => void;
}

/** compact のとき、この人数以下のグループは横に並べる */
const SMALL_GROUP = 4;

export function CharacterGrid({ groups, solved, revealed, hints, unsolvedOnly, flashIds, compact, sub, revealAll, onSelect }: Props) {
  return (
    <div className={`groups${compact ? ' compact' : ''}`}>
      {groups.map((g) => {
        const done = g.characters.filter((c) => solved.has(c.id)).length;
        const visible = unsolvedOnly && !revealAll ? g.characters.filter((c) => !solved.has(c.id)) : g.characters;
        const renderTiles = (list: Character[]) =>
          list.map((c) => {
            const state = revealAll || solved.has(c.id) ? 'solved' : revealed ? 'revealed' : 'hidden';
            const tile = (
              <Tile
                key={c.id}
                character={c}
                state={state}
                hintCount={revealAll ? 0 : (hints[c.id]?.length ?? 0)}
                flash={flashIds.has(c.id)}
                sub={sub}
                onSelect={onSelect}
              />
            );
            if (!g.showAffiliation) return tile;
            // 所属は答えのヒントになるので、正解（またはギブアップ）するまで出さない
            return (
              <div key={c.id} className="tile-wrap">
                {tile}
                <span className="tile-caption">{state === 'hidden' ? '' : c.affiliation && c.affiliation !== 'なし' ? c.affiliation : '所属なし'}</span>
              </div>
            );
          });
        return (
          <section
            key={g.key}
            className={`group${compact && g.characters.length <= SMALL_GROUP ? ' small' : ''}`}
            style={{ '--group': g.color, '--n': visible.length } as CSSProperties}
          >
            <h2 className="group-title">
              <span className="group-label">{g.label}</span>
              <span className="group-count">{revealAll ? `${g.characters.length}人` : `${done} / ${g.characters.length}`}</span>
              {!revealAll && done === g.characters.length && <span className="group-complete">COMPLETE</span>}
            </h2>
            {revealAll && g.children ? (
              <div className="subgroups">
              {g.children.map((child) => (
                <div key={child.key} className="subgroup" style={{ '--sub': child.color } as CSSProperties}>
                  <h3 className="subgroup-title">
                    {child.label}
                    <span className="group-count">{child.characters.length}人</span>
                  </h3>
                  <div className="grid">{renderTiles(child.characters)}</div>
                </div>
              ))}
              </div>
            ) : visible.length > 0 ? (
              <div className="grid">{renderTiles(visible)}</div>
            ) : (
              <p className="group-empty">このグループは全員正解しました。</p>
            )}
          </section>
        );
      })}
    </div>
  );
}

interface TileProps {
  character: Character;
  state: 'hidden' | 'solved' | 'revealed';
  hintCount: number;
  flash: boolean;
  sub: SubHint;
  onSelect: (c: Character) => void;
}

const NEUTRAL = '#8d96a8';
const RARITY_COLOR = { 5: '#e0ac52', 4: '#a98ae6' } as const;

/** 「?」のマスに出すヒント（色・文字・読み上げ用の説明） */
function subHint(c: Character, sub: SubHint): { color: string; text: string; spoken: string } {
  const el = elementOf(c.element);
  switch (sub) {
    case 'element':
      return { color: el.color, text: '', spoken: `${el.label}元素の` };
    case 'weapon':
      return { color: NEUTRAL, text: c.weapon, spoken: `${c.weapon}の` };
    case 'region':
      return { color: NEUTRAL, text: c.region || 'その他', spoken: `${c.region || 'その他'}の` };
    case 'rarity':
      return { color: RARITY_COLOR[c.rarity], text: `★${c.rarity}`, spoken: `星${c.rarity}の` };
    case 'none':
      return { color: NEUTRAL, text: '', spoken: '' };
  }
}

const Tile = memo(function Tile({ character: c, state, hintCount, flash, sub, onSelect }: TileProps) {
  const el = elementOf(c.element);
  const hint = subHint(c, sub);
  const label =
    state === 'hidden'
      ? `${hint.spoken}未回答キャラクター。ヒントを見る${hintCount ? `（ヒント${hintCount}回使用）` : ''}`
      : `${c.name}（${el.label}元素）${state === 'revealed' ? '・未回答' : ''}`;
  return (
    <button
      type="button"
      className={`tile ${state} rarity-${c.rarity}${flash ? ' flash' : ''}${state === 'hidden' && hint.text ? ' has-sub' : ''}`}
      // 未回答のマスはサブのヒントの色、正解後は元素の色
      style={{ '--el': state === 'hidden' ? hint.color : el.color } as CSSProperties}
      onClick={() => onSelect(c)}
      aria-label={label}
      title={state === 'hidden' ? 'ヒントを見る' : c.name}
    >
      {state === 'hidden' ? (
        <>
          <span className="tile-q" aria-hidden="true">
            ?
          </span>
          {hint.text && (
            <span className={`tile-sub${hint.text.length >= 5 ? ' long' : ''}`} aria-hidden="true">
              {hint.text}
            </span>
          )}
          {hintCount > 0 && (
            <span className="tile-hints" aria-hidden="true">
              {hintCount}
            </span>
          )}
        </>
      ) : (
        <>
          <CharacterImage character={c} />
          <span className="tile-name">{c.name}</span>
        </>
      )}
    </button>
  );
});
