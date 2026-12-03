import type { Character, Element } from '../types.ts';
import { compareRelease, versionLabel } from './version.ts';

export const ELEMENTS: { key: Element; label: string; color: string }[] = [
  { key: 'pyro', label: '炎', color: '#e8674a' },
  { key: 'hydro', label: '水', color: '#3f9de0' },
  { key: 'anemo', label: '風', color: '#4dbf9f' },
  { key: 'electro', label: '雷', color: '#a771df' },
  { key: 'dendro', label: '草', color: '#86b83c' },
  { key: 'cryo', label: '氷', color: '#86cfe0' },
  { key: 'geo', label: '岩', color: '#e0ad45' },
];

export const elementOf = (key: Element) => ELEMENTS.find((e) => e.key === key)!;

/** 地域の表示順。ここにない地域は末尾に追加される */
export const REGION_ORDER = [
  'モンド', '璃月', '稲妻', 'スメール', 'フォンテーヌ', 'ナタ', 'ナド・クライ', 'スネージナヤ', 'その他',
];

export type HintKey = 'element' | 'rarity' | 'weapon' | 'region' | 'version' | 'cv' | 'initial';

export const HINTS: { key: HintKey; label: string; value: (c: Character) => string }[] = [
  { key: 'element', label: '元素', value: (c) => `${elementOf(c.element).label}元素` },
  { key: 'rarity', label: 'レア度', value: (c) => '★'.repeat(c.rarity) },
  { key: 'weapon', label: '武器種', value: (c) => c.weapon },
  { key: 'region', label: '出身地域', value: (c) => c.region || '不明' },
  { key: 'version', label: '実装バージョン', value: (c) => versionLabel(c.version) },
  { key: 'cv', label: '声優（日本語）', value: (c) => c.cv || '不明' },
  {
    key: 'initial',
    label: '名前の1文字目',
    value: (c) => {
      const katakana = /^[ァ-ヶー]/.test(c.name);
      const head = katakana ? c.name[0] : (c.readings[0]?.[0] ?? c.name[0]);
      return `「${head}」から始まる${katakana || !c.readings[0] ? '' : '（読み）'}`;
    },
  },
];

/** 「?」のマスに表示するヒント（サブ） */
export type SubHint = 'element' | 'weapon' | 'region' | 'rarity' | 'none';

export const SUB_OPTIONS: { key: SubHint; label: string }[] = [
  { key: 'element', label: '元素' },
  { key: 'weapon', label: '武器種' },
  { key: 'region', label: '地域' },
  { key: 'rarity', label: 'レア度' },
  { key: 'none', label: 'なし' },
];

export type GroupBy = 'element' | 'weapon' | 'region' | 'affiliation' | 'version' | 'birthday';

/** 図鑑モードの「小分け」（各グループの中をさらに分ける） */
export type ZukanSub = 'none' | 'element' | 'weapon' | 'region' | 'rarity' | 'version';

export const ZUKAN_SUB_OPTIONS: { key: ZukanSub; label: string }[] = [
  { key: 'none', label: 'なし' },
  { key: 'element', label: '元素' },
  { key: 'weapon', label: '武器種' },
  { key: 'region', label: '地域' },
  { key: 'rarity', label: 'レア度' },
  { key: 'version', label: '実装時期' },
];

/** 並びとマスの表示から、最初から見えている情報（ヒント扱いしない） */
export function visibleHints(groupBy: GroupBy, sub: SubHint): Set<HintKey> {
  const visible = new Set<HintKey>();
  if (groupBy === 'element' || sub === 'element') visible.add('element');
  if (groupBy === 'weapon' || sub === 'weapon') visible.add('weapon');
  if (groupBy === 'region' || sub === 'region') visible.add('region');
  if (sub === 'rarity') visible.add('rarity');
  return visible;
}

export const GROUP_OPTIONS: { key: GroupBy; label: string }[] = [
  { key: 'element', label: '元素別' },
  { key: 'weapon', label: '武器種別' },
  { key: 'region', label: '地域別' },
  { key: 'affiliation', label: '所属別' },
  { key: 'version', label: '実装時期別' },
  { key: 'birthday', label: '誕生日順' },
];

/** 「7月15日」→ [7, 15]。読めなければ null */
function parseBirthday(s: string): [number, number] | null {
  const m = s.match(/(\d{1,2})月(\d{1,2})日/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** 武器種の表示順（ゲーム内の順）。ここにない武器種は末尾に追加される */
const WEAPON_ORDER = ['片手剣', '両手剣', '長柄武器', '弓', '法器'];

/** HoYoWiki の所属の表記ゆれをまとめる */
const AFFILIATION_ALIASES: Record<string, string> = {
  ファデュイ第一近衛擲弾兵団: 'ファデュイ',
  なし: '',
};

/** この人数に満たない所属は、グループ名で答えが分かってしまうので「その他」にまとめる */
const MIN_AFFILIATION_SIZE = 2;

const regionRank = (r: string) => {
  const i = REGION_ORDER.indexOf(r || 'その他');
  return i < 0 ? REGION_ORDER.length : i;
};

/** グループ内で一番多い地域（所属グループの並び順に使う） */
function mainRegion(list: Character[]): string {
  const count = new Map<string, number>();
  for (const c of list) count.set(c.region || 'その他', (count.get(c.region || 'その他') ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || regionRank(a[0]) - regionRank(b[0]))[0][0];
}

function groupByAffiliation(characters: Character[]): Group[] {
  const byName = new Map<string, Character[]>();
  for (const c of characters) {
    const name = AFFILIATION_ALIASES[c.affiliation] ?? c.affiliation;
    if (name) byName.set(name, [...(byName.get(name) ?? []), c]);
  }
  const named = [...byName.entries()]
    .filter(([, list]) => list.length >= MIN_AFFILIATION_SIZE)
    .map(([name, list]) => ({ name, list, region: mainRegion(list) }))
    .sort((a, b) => regionRank(a.region) - regionRank(b.region) || b.list.length - a.list.length);
  const inNamed = new Set(named.flatMap((g) => g.list.map((c) => c.id)));

  // 1人だけの所属や所属なしのキャラは、まとめて「その他」へ（地域順に並べる）
  const rest = characters
    .filter((c) => !inNamed.has(c.id))
    .sort((a, b) => regionRank(a.region) - regionRank(b.region) || compareRelease(a, b));
  return [
    ...named.map((g) => ({ key: `a:${g.name}`, label: g.name, characters: [...g.list].sort(compareRelease) })),
    ...(rest.length
      ? [{ key: 'rest', label: 'その他（1人だけの所属）', characters: rest, showAffiliation: true }]
      : []),
  ];
}

export interface Group {
  key: string;
  label: string;
  color?: string;
  characters: Character[];
  /** カードの下に所属を表示する（所属別の「その他」で使う） */
  showAffiliation?: boolean;
  /** 図鑑モードの小分け */
  children?: Group[];
}

export function groupCharacters(characters: Character[], by: GroupBy | 'rarity'): Group[] {
  if (by === 'rarity') {
    return ([5, 4] as const)
      .map((r) => ({
        key: `r:${r}`,
        label: '★'.repeat(r),
        color: r === 5 ? '#e0ac52' : '#a98ae6',
        characters: characters.filter((c) => c.rarity === r).sort(compareRelease),
      }))
      .filter((g) => g.characters.length > 0);
  }
  if (by === 'element') {
    return ELEMENTS.map((e) => ({
      key: e.key,
      label: `${e.label}元素`,
      color: e.color,
      characters: characters.filter((c) => c.element === e.key),
    })).filter((g) => g.characters.length > 0);
  }
  if (by === 'affiliation') return groupByAffiliation(characters);
  if (by === 'birthday') {
    // 1月〜12月に分け、月の中は日付順（誕生日が不明なキャラは最後）
    const months = new Map<number, Character[]>();
    for (const c of characters) {
      const month = parseBirthday(c.birthday)?.[0] ?? 13;
      months.set(month, [...(months.get(month) ?? []), c]);
    }
    return [...months.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([month, list]) => ({
        key: `b:${month}`,
        label: month === 13 ? '誕生日不明' : `${month}月`,
        characters: [...list].sort(
          (a, b) => (parseBirthday(a.birthday)?.[1] ?? 99) - (parseBirthday(b.birthday)?.[1] ?? 99) || compareRelease(a, b),
        ),
      }));
  }
  if (by === 'weapon') {
    const rank = (w: string) => (WEAPON_ORDER.includes(w) ? WEAPON_ORDER.indexOf(w) : WEAPON_ORDER.length);
    const weapons = [...new Set(characters.map((c) => c.weapon))].sort((a, b) => rank(a) - rank(b));
    return weapons.map((w) => ({
      key: `w:${w}`,
      label: w,
      characters: characters.filter((c) => c.weapon === w).sort(compareRelease),
    }));
  }
  if (by === 'region') {
    const regions = [...new Set(characters.map((c) => c.region || 'その他'))].sort(
      (a, b) => regionRank(a) - regionRank(b),
    );
    return regions.map((r) => ({
      key: r,
      label: r,
      characters: characters
        .filter((c) => (c.region || 'その他') === r)
        .sort(compareRelease),
    }));
  }
  const majors = [...new Set(characters.map((c) => Math.floor(c.versionOrder)))].sort((a, b) => a - b);
  return majors.map((m) => ({
    key: String(m),
    label: m === 6 ? 'Ver.6.x（Luna）' : `Ver.${m}.x`,
    characters: characters
      .filter((c) => Math.floor(c.versionOrder) === m)
      .sort(compareRelease),
  }));
}
