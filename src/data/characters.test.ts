import { describe, expect, it } from 'vitest';
import data from './characters.json';
import type { CharacterData } from '../types.ts';

const { characters } = data as CharacterData;

describe('キャラクターデータ', () => {
  it('ID・画像ファイル・画像の取得元が重複しない', () => {
    const unique = (values: string[]) => new Set(values).size === values.length;
    expect(unique(characters.map((c) => c.id))).toBe(true);
    expect(unique(characters.map((c) => c.image))).toBe(true);
    expect(unique(characters.map((c) => c.iconSource))).toBe(true);
  });

  it('画像ファイル名はそのキャラ自身のIDから作られている', () => {
    for (const c of characters) {
      expect(c.image, c.name).toMatch(new RegExp(`^characters/${c.id}-[0-9a-f]{8}\\.webp$`));
    }
  });
});

describe('実装日', () => {
  it('実装日は YYYY-MM-DD で、データの更新日（日本時間）以前＝実装済み', () => {
    // paimon.moe が使えなかったときは実装日が空になることがある（プルリクエストで人が確認する）
    const updatedJst = new Date(new Date(data.updatedAt).getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
    for (const c of characters.filter((c) => c.releaseDate)) {
      expect(c.releaseDate, c.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.releaseDate <= updatedJst, `${c.name} ${c.releaseDate}`).toBe(true);
    }
  });

  it('同じバージョン内は実装日の順に並ぶ', () => {
    for (let i = 1; i < characters.length; i++) {
      const [a, b] = [characters[i - 1], characters[i]];
      if (a.element === b.element && a.versionOrder === b.versionOrder) {
        expect((a.releaseDate || '9999') <= (b.releaseDate || '9999'), `${a.name} → ${b.name}`).toBe(true);
      }
    }
  });
});
