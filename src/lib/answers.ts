import type { Character } from '../types.ts';

/**
 * 回答を比べやすい形にそろえる。フルネームの完全一致が原則で、そろえるのは次だけ。
 * - 全角/半角・大文字/小文字（英語名の「Hu Tao」「hutao」など）
 * - 空白と記号
 * - カタカナ → ひらがな（「アンバー」「あんばー」「あンばー」は同じ）
 * 長音・小さい文字・ヴの書き換えなどの言い換えは受け付けない（「あんば」「いえらん」は不正解）。
 */
export function normalize(input: string): string {
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s・･.,，、。'’`"“”!！?？\-‐－_~〜「」『』()（）［］[\]]/g, '')
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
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

/** 入力が誰かのフルネームの一部（2文字以上）か。「フルネームで入力してください」の案内に使う */
export function isPartOfName(index: AnswerIndex, input: string): boolean {
  const key = normalize(input);
  if ([...key].length < 2) return false;
  for (const name of index.keys()) if (name !== key && name.includes(key)) return true;
  return false;
}

/**
 * 入力が、別のキャラ（except 以外）の答えの途中でもあるか。
 * 例:「しょう」（魈）は「しょうり」（鍾離）の途中なので、入力中に自動で正解にしない
 */
export function isStartOfOtherAnswer(index: AnswerIndex, input: string, except: Set<string>): boolean {
  const key = normalize(input);
  if (!key) return false;
  for (const [name, ids] of index) {
    if (name !== key && name.startsWith(key) && ids.some((id) => !except.has(id))) return true;
  }
  return false;
}

export function findCharacters(index: AnswerIndex, input: string): string[] {
  const key = normalize(input);
  return key ? (index.get(key) ?? []) : [];
}
