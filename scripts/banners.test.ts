import { describe, expect, it } from 'vitest';
import { makeIdResolver, parseBanners, releaseDateOf, toJstDate } from './banners.ts';

// paimon.moe の banners.js と同じ形の小さなサンプル（コメントアウトされた祈願・複数行の配列を含む）
const SAMPLE = `export const banners = {
  standard: [
    { name: 'Wanderlust Invocation', start: '2000-01-01 00:00:00', end: '2200-01-01 00:00:00' },
  ],
  characters: [
    {
      name: 'Ballad in Goblets',
      start: '2020-09-28 00:00:00',
      featured: ['venti'],
      featuredRare: ['barbara', 'fischl', 'xiangling'],
      version: '1.0',
    },
    {
      name: 'Sparkling Steps',
      start: '2020-10-20 18:00:00',
      featured: ['klee'],
      featuredRare: [
        'xingqiu',
        'sucrose',
      ],
      version: '1.0',
    },
    // {
    //   name: 'Commented out',
    //   start: '2019-01-01 00:00:00',
    //   featured: ['tartaglia'],
    //   version: '1.0',
    // },
    {
      name: 'Farewell of Snezhnaya',
      start: '2020-11-11 06:00:00',
      featured: ['tartaglia'],
      featuredRare: ['diona', 'beidou'],
      version: '1.1',
    },
  ],
  weapons: [
    { name: 'Epitome Invocation', start: '2020-09-28 00:00:00', featured: ['amos_bow'], version: '1.0' },
  ],
};`;

const banners = parseBanners(SAMPLE);
const date = (versionKey: string, id?: string) => {
  const d = releaseDateOf(banners, versionKey, id);
  return d ? toJstDate(d) : undefined;
};

describe('parseBanners', () => {
  it('キャラ祈願だけを読み、コメントアウトされた祈願は無視する', () => {
    expect(banners).toHaveLength(3);
    expect(banners.flatMap((b) => b.characters)).not.toContain('amos_bow');
    expect(banners[1].characters).toEqual(['klee', 'xingqiu', 'sucrose']);
  });
});

describe('releaseDateOf', () => {
  it('そのバージョンの祈願で初登場したキャラは祈願の開始日', () => {
    expect(date('1.0', 'klee')).toBe('2020-10-20');
    expect(date('1.1', 'tartaglia')).toBe('2020-11-11');
    expect(date('1.1', 'diona')).toBe('2020-11-11');
  });

  it('1.0 の★4や常設キャラはサービス開始日（後からピックアップされても）', () => {
    expect(date('1.0', 'sucrose')).toBe('2020-09-28');
    expect(date('1.0', 'beidou')).toBe('2020-09-28');
  });

  it('祈願に出ないキャラはバージョンの開始日、祈願がまだないバージョンは不明', () => {
    expect(date('1.0', undefined)).toBe('2020-09-28');
    expect(date('9.9', undefined)).toBeUndefined();
  });
});

describe('makeIdResolver', () => {
  it('英語名から paimon.moe のIDを探す', () => {
    const resolve = makeIdResolver(banners);
    expect(resolve('Klee')).toBe('klee');
    expect(resolve('Tartaglia')).toBe('tartaglia');
    expect(resolve('Paimon')).toBeUndefined();
    expect(resolve('Anything', 'venti')).toBe('venti');
  });
});
