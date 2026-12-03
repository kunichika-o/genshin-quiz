import type { Character } from '../types.ts';

const SMALL_KANA: Record<string, string> = {
  ぁ: 'あ', ぃ: 'い', ぅ: 'う', ぇ: 'え', ぉ: 'お',
  ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ゎ: 'わ', っ: 'つ', ゕ: 'か', ゖ: 'け',
};

/**
 * 回答の表記ゆれを吸収する。
 * - 全角/半角・大文字/小文字・空白・記号を無視
 * - カタカナ → ひらがな
 * - ヴ行 → バ行（「まーびか」でも「まーゔぃか」でも可）
 * - 小書き仮名 → 通常の仮名、長音「ー」は無視（「いえらん」「ふうたお」なども可）
 */
export function normalize(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s・･.,，、。'’`"“”!！?？\-‐－_~〜「」『』()（）［］[\]]/g, '')
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/ゔぁ/g, 'ば')
    .replace(/ゔぃ/g, 'び')
    .replace(/ゔぇ/g, 'べ')
    .replace(/ゔぉ/g, 'ぼ')
    .replace(/ゔ/g, 'ぶ')
    .replace(/[ぁぃぅぇぉゃゅょゎっゕゖ]/g, (ch) => SMALL_KANA[ch] ?? ch)
    .replace(/[ーｰ]/g, '');
}

/** そのキャラクターの正解として受け付ける文字列（正規化前） */
export function acceptedAnswers(c: Character): string[] {
  return [c.name, c.nameEn, ...c.readings, ...c.aliases].filter(Boolean);
}

export type AnswerIndex = Map<string, string[]>;

/** 正規化済みの回答 → キャラクターID の索引 */
export function buildAnswerIndex(characters: Character[]): AnswerIndex {
  const index: AnswerIndex = new Map();
  for (const c of characters) {
    for (const answer of acceptedAnswers(c)) {
      const key = normalize(answer);
      if (!key) continue;
      const ids = index.get(key) ?? [];
      if (!ids.includes(c.id)) ids.push(c.id);
      index.set(key, ids);
    }
  }
  return index;
}

export function findCharacters(index: AnswerIndex, input: string): string[] {
  const key = normalize(input);
  return key ? (index.get(key) ?? []) : [];
}
