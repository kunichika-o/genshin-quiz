import { describe, expect, it } from 'vitest';
import data from '../data/characters.json';
import type { CharacterData } from '../types.ts';
import { acceptedAnswers, buildAnswerIndex, findCharacters, normalize } from './answers.ts';
import { versionOrder } from './version.ts';

const { characters } = data as CharacterData;
const index = buildAnswerIndex(characters);
const nameOf = (input: string) => findCharacters(index, input).map((id) => characters.find((c) => c.id === id)!.name);

describe('normalize', () => {
  it('カタカナ・ひらがな・全角半角・空白を同一視する', () => {
    expect(normalize('フリーナ')).toBe(normalize('ふりーな'));
    expect(normalize('ﾌﾘｰﾅ')).toBe(normalize('フリーナ'));
    expect(normalize(' Hu  Tao ')).toBe(normalize('hutao'));
  });

  it('ヴ・小書き仮名・長音の表記ゆれを吸収する', () => {
    expect(normalize('マーヴィカ')).toBe(normalize('まーびか'));
    expect(normalize('いぇらん')).toBe(normalize('いえらん'));
    expect(normalize('フータオ')).toBe('ふたお');
  });
});

describe('回答判定（実データ）', () => {
  it('正式名・読み・英語名・別名で正解できる', () => {
    expect(nameOf('胡桃')).toEqual(['胡桃']);
    expect(nameOf('ふーたお')).toEqual(['胡桃']);
    expect(nameOf('Hu Tao')).toEqual(['胡桃']);
    expect(nameOf('かえではらかずは')).toEqual(['楓原万葉']);
    expect(nameOf('万葉')).toEqual(['楓原万葉']);
    expect(nameOf('ねふぇる')).toEqual(['ネフェル']);
    expect(nameOf('raiden shogun')).toEqual(['雷電将軍']);
  });

  it('不正解は空', () => {
    expect(nameOf('パイモン')).toEqual([]);
    expect(nameOf('')).toEqual([]);
  });

  it('1つの答えが複数のキャラクターに当たらない', () => {
    const collisions = [...index.entries()].filter(([, ids]) => ids.length > 1);
    expect(collisions).toEqual([]);
  });

  it('全キャラクターに正解できる答えがある', () => {
    for (const c of characters) {
      expect(acceptedAnswers(c).length, c.name).toBeGreaterThan(0);
      expect(findCharacters(index, c.name), c.name).toContain(c.id);
    }
  });

  it('旅人やドールは含まれない', () => {
    expect(characters.some((c) => /^(旅人|ドール)/.test(c.name))).toBe(false);
  });
});

describe('versionOrder', () => {
  it('数値表記と Luna 表記を並べられる', () => {
    expect(versionOrder('1.3')).toBe(1.3);
    expect(versionOrder('Luna I')).toBe(6);
    expect(versionOrder('Luna IV')).toBeCloseTo(6.3);
    expect(versionOrder('2.2（PSプラットフォームでは2.1）')).toBe(2.2);
    expect(versionOrder('5.8')).toBeLessThan(versionOrder('Luna I'));
    expect(versionOrder('Luna VIII')).toBeLessThan(versionOrder('7.0'));
  });
});
