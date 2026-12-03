export type Element = 'pyro' | 'hydro' | 'anemo' | 'electro' | 'dendro' | 'cryo' | 'geo';

export interface Character {
  /** HoYoWiki の entry_page_id。保存データのキーにも使う */
  id: string;
  /** 日本語の正式名 */
  name: string;
  /** 英語名 */
  nameEn: string;
  /** ひらがな読み（カタカナ名は自動で判定するので空でもよい） */
  readings: string[];
  /** 略称などの別解 */
  aliases: string[];
  element: Element;
  weapon: string;
  region: string;
  rarity: 4 | 5;
  /** HoYoWiki の表記そのまま（例: "1.3", "Luna IV", "7.1"） */
  version: string;
  /** 並び替え用の数値（例: 1.3, 6.3, 7.1） */
  versionOrder: number;
  /** 実装日（日本時間 YYYY-MM-DD）。paimon.moe の祈願データから求める。不明なら空 */
  releaseDate: string;
  birthday: string;
  cv: string;
  affiliation: string;
  /** public/ からの相対パス */
  image: string;
  /** 取得元の画像URL（変更検知用） */
  iconSource: string;
}

export interface CharacterData {
  updatedAt: string;
  source: string;
  characters: Character[];
}
