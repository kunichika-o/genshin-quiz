import { describe, expect, it } from 'vitest';
import data from '../data/characters.json';
import type { CharacterData } from '../types.ts';
import { acceptedAnswers, buildAnswerIndex, findCharacters, isPartOfName, isStartOfOtherAnswer, normalize } from './answers.ts';
import { versionOrder } from './version.ts';

const { characters } = data as CharacterData;
const index = buildAnswerIndex(characters);
const nameOf = (input: string) => findCharacters(index, input).map((id) => characters.find((c) => c.id === id)!.name);

describe('normalize', () => {
  it('カタカナ・ひらがな（混在も）・全角半角・空白・大文字小文字を同一視する', () => {
    expect(normalize('フリーナ')).toBe(normalize('ふりーな'));
    expect(normalize('あンばー')).toBe(normalize('アンバー'));
    expect(normalize('ﾌﾘｰﾅ')).toBe(normalize('フリーナ'));
    expect(normalize(' Hu  Tao ')).toBe(normalize('hutao'));
  });

  it('長音・小さい文字・ヴの言い換えは同一視しない（フルネーム完全一致）', () => {
    expect(normalize('あんば')).not.toBe(normalize('アンバー'));
    expect(normalize('いえらん')).not.toBe(normalize('いぇらん'));
    expect(normalize('まーびか')).not.toBe(normalize('マーヴィカ'));
  });
});

describe('回答判定（実データ）', () => {
  it('正式名・ひらがな読み・英語名のフルネームで正解できる', () => {
    expect(nameOf('胡桃')).toEqual(['胡桃']);
    expect(nameOf('ふーたお')).toEqual(['胡桃']);
    expect(nameOf('Hu Tao')).toEqual(['胡桃']);
    expect(nameOf('鍾離')).toEqual(['鍾離']);
    expect(nameOf('しょうり')).toEqual(['鍾離']);
    expect(nameOf('かえではらかずは')).toEqual(['楓原万葉']);
    expect(nameOf('あンばー')).toEqual(['アンバー']);
    expect(nameOf('まーゔぃか')).toEqual(['マーヴィカ']);
    expect(nameOf('raiden shogun')).toEqual(['雷電将軍']);
  });

  it('名前の一部・漢字とかなの混在・言い換えは不正解', () => {
    for (const input of ['万葉', 'かずは', '鍾り', 'あんば', 'まーびか', 'いえらん', 'kazuha']) {
      expect(nameOf(input), input).toEqual([]);
    }
  });

  it('名前の一部を入力したことを判定できる（「フルネームで」の案内用）', () => {
    expect(isPartOfName(index, '万葉')).toBe(true);
    expect(isPartOfName(index, 'かずは')).toBe(true);
    expect(isPartOfName(index, '鍾り')).toBe(false);
    expect(isPartOfName(index, 'ぱいもん')).toBe(false);
    expect(isPartOfName(index, 'あ')).toBe(false);
  });

  it('別キャラの名前の途中でもある入力を判定できる（入力中の自動正解を待つ用）', () => {
    const id = (name: string) => characters.find((c) => c.name === name)!.id;
    expect(isStartOfOtherAnswer(index, 'しょう', new Set())).toBe(true); // 鍾離（しょうり）の途中
    expect(isStartOfOtherAnswer(index, 'しょう', new Set([id('鍾離')]))).toBe(false); // 鍾離を正解済みなら待たない
    expect(isStartOfOtherAnswer(index, 'りね', new Set())).toBe(true); // リネット
    expect(isStartOfOtherAnswer(index, 'かんう', new Set())).toBe(true); // 閑雲（かんうん）
    expect(isStartOfOtherAnswer(index, 'ふーたお', new Set())).toBe(false);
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
