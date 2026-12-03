import { describe, expect, it } from 'vitest';
import data from '../data/characters.json';
import type { CharacterData } from '../types.ts';
import { GROUP_OPTIONS, groupCharacters, visibleHints } from './meta.ts';

const { characters } = data as CharacterData;

describe('groupCharacters', () => {
  for (const { key, label } of GROUP_OPTIONS) {
    it(`${label}: 全キャラがちょうど1回ずつ表示される`, () => {
      const ids = groupCharacters(characters, key).flatMap((g) => g.characters.map((c) => c.id));
      expect(ids.length).toBe(characters.length);
      expect(new Set(ids).size).toBe(characters.length);
    });
  }

  it('所属別: グループ名で答えが分からないよう、1人だけの所属グループは作らない', () => {
    const named = groupCharacters(characters, 'affiliation').filter((g) => g.key !== 'rest');
    for (const g of named) expect(g.characters.length, g.label).toBeGreaterThanOrEqual(2);
  });
});

describe('visibleHints', () => {
  it('並びとマスの表示で見えている情報だけをヒント扱いから外す', () => {
    expect([...visibleHints('element', 'element')]).toEqual(['element']);
    expect([...visibleHints('weapon', 'none')]).toEqual(['weapon']);
    expect([...visibleHints('affiliation', 'none')]).toEqual([]);
    expect(new Set(visibleHints('region', 'rarity'))).toEqual(new Set(['region', 'rarity']));
  });
});
