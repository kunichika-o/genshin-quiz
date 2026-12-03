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

describe('誕生日順', () => {
  it('1月から12月の順に並び、月の中は日付順', () => {
    const groups = groupCharacters(characters, 'birthday');
    expect(groups[0].label).toBe('1月');
    expect(groups.at(-1)!.label).toBe('12月');
    for (const g of groups) {
      const days = g.characters.map((c) => Number(c.birthday.match(/月(\d+)日/)![1]));
      expect(days, g.label).toEqual([...days].sort((a, b) => a - b));
    }
  });
});

describe('図鑑の小分け', () => {
  it('レア度でも全キャラがちょうど1回ずつ分かれる', () => {
    const ids = groupCharacters(characters, 'rarity').flatMap((g) => g.characters.map((c) => c.id));
    expect(new Set(ids).size).toBe(characters.length);
    expect(ids.length).toBe(characters.length);
  });

  it('並び × 小分けのどの組み合わせでも、各グループのキャラが欠けず重複しない', () => {
    for (const { key: main } of GROUP_OPTIONS) {
      for (const sub of ['element', 'weapon', 'region', 'rarity', 'version'] as const) {
        for (const g of groupCharacters(characters, main)) {
          const ids = groupCharacters(g.characters, sub).flatMap((child) => child.characters.map((c) => c.id));
          expect(ids.length, `${main}/${sub}/${g.label}`).toBe(g.characters.length);
          expect(new Set(ids).size).toBe(g.characters.length);
        }
      }
    }
  });
});
