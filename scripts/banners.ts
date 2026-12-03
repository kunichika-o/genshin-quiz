/**
 * paimon.moe（MIT License）の祈願データから、キャラクターごとの実装日を求める。
 * https://github.com/MadeBaruna/paimon-moe/blob/main/src/data/banners.js
 *
 * banners.js は JavaScript なので、実行はせず文字列として読み取る。
 */

const BANNERS_URL = 'https://raw.githubusercontent.com/MadeBaruna/paimon-moe/main/src/data/banners.js';
/** 最新の祈願がこれより古ければ、paimon.moe の更新が止まったとみなす */
const STALE_DAYS = 75;

export interface Banner {
  /** 開始日時（UTC+8 とみなす） */
  start: Date;
  version: string;
  /** ピックアップ★5 */
  featured: string[];
  /** ★5 と ★4 のピックアップ全員 */
  characters: string[];
}

export type BannerData =
  | { ok: true; banners: Banner[]; latest: Date }
  | { ok: false; reason: string };

function parseDate(s: string): Date {
  return new Date(`${s.replace(' ', 'T')}+08:00`);
}

const listOf = (block: string, key: string) =>
  [...(block.match(new RegExp(`\\b${key}:\\s*\\[([^\\]]*)\\]`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);

export function parseBanners(source: string): Banner[] {
  // 行頭がコメントの行を除き、characters: [ ... ] の部分だけを取り出す
  const text = source
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  const start = text.indexOf('characters: [');
  if (start < 0) return [];
  const rest = text.slice(start);
  const end = rest.search(/\n {2}\w+: \[/);
  const section = end > 0 ? rest.slice(0, end) : rest;

  const banners: Banner[] = [];
  for (const [, block] of section.matchAll(/\{([^{}]*)\}/g)) {
    const startText = block.match(/\bstart:\s*'([^']+)'/)?.[1];
    if (!startText) continue;
    banners.push({
      start: parseDate(startText),
      version: block.match(/\bversion:\s*'([^']+)'/)?.[1] ?? '',
      featured: listOf(block, 'featured'),
      characters: [...listOf(block, 'featured'), ...listOf(block, 'featuredRare')],
    });
  }
  return banners.filter((b) => !Number.isNaN(b.start.getTime()));
}

export async function fetchBanners(now: Date): Promise<BannerData> {
  try {
    const res = await fetch(BANNERS_URL);
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    const banners = parseBanners(await res.text());
    if (banners.length < 50) return { ok: false, reason: `祈願を ${banners.length} 件しか読み取れませんでした（形式が変わった可能性）` };
    const latest = new Date(Math.max(...banners.map((b) => b.start.getTime())));
    const ageDays = (now.getTime() - latest.getTime()) / 86_400_000;
    if (ageDays > STALE_DAYS) {
      return { ok: false, reason: `最新の祈願が ${Math.floor(ageDays)} 日前のもので、更新が止まっている可能性があります` };
    }
    return { ok: true, banners, latest };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

const normalizeId = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');

/** 英語名から paimon.moe のキャラID（例: hu_tao）を探す */
export function makeIdResolver(banners: Banner[]) {
  const byKey = new Map<string, string>();
  for (const b of banners) for (const id of b.characters) byKey.set(normalizeId(id), id);
  return (nameEn: string, override?: string): string | undefined => {
    if (override) return override;
    const key = normalizeId(nameEn);
    if (!key) return undefined;
    if (byKey.has(key)) return byKey.get(key);
    // 「Raiden Shogun」と「raiden_shogun」のような差は上で吸収済み。
    // 姓名の片方だけのID（例: 英名が長い場合）に一意に当たるときだけ採用する
    const candidates = [...byKey.entries()].filter(
      ([k]) => k.length >= 4 && (key.startsWith(k) || key.endsWith(k) || k.startsWith(key)),
    );
    return candidates.length === 1 ? candidates[0][1] : undefined;
  };
}

/**
 * 実装日を求める。
 * - そのバージョンの祈願で初登場したキャラ → その祈願の開始日
 * - 祈願に出ない配布キャラ → そのバージョンの最初の祈願の開始日
 * - Ver.1.0 は限定★5（ウェンティ・クレー）以外、全員がサービス開始日から常設祈願で入手できた
 *   → 後からピックアップされた日ではなく、サービス開始日
 * - そのバージョンの祈願がまだ1つもない → 不明（未実装）
 */
export function releaseDateOf(
  banners: Banner[],
  versionKey: string,
  bannerId: string | undefined,
): Date | undefined {
  const sorted = [...banners].sort((a, b) => a.start.getTime() - b.start.getTime());
  const versionStart = sorted.find((b) => b.version === versionKey)?.start;
  const debut = bannerId ? sorted.find((b) => b.characters.includes(bannerId)) : undefined;
  if (!debut || debut.version !== versionKey) return versionStart;
  if (versionKey === '1.0' && !debut.featured.includes(bannerId!)) return versionStart;
  return debut.start;
}

/** 日本時間の日付（YYYY-MM-DD） */
export function toJstDate(d: Date): string {
  return new Date(d.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}
