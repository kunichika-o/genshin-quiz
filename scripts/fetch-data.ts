/**
 * HoYoWiki からキャラクター一覧と詳細を取得して src/data/characters.json を更新する。
 * 画像はリポジトリに入れず、scripts/fetch-images.ts でビルド時に取得する。
 *
 *   npm run fetch-data
 */
import { createHash } from 'node:crypto';
import { access, appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Character, CharacterData, Element } from '../src/types.ts';
import { compareRelease, versionOrder } from '../src/lib/version.ts';
import { fetchBanners, makeIdResolver, releaseDateOf, toJstDate } from './banners.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = join(ROOT, 'src/data/characters.json');
const OVERRIDES_FILE = join(ROOT, 'data/overrides.json');

const API = 'https://sg-wiki-api-static.hoyolab.com/hoyowiki/genshin/wapi';
const CHARACTER_MENU_ID = '2';
const PAGE_SIZE = 50;

const ELEMENTS: Element[] = ['pyro', 'hydro', 'anemo', 'electro', 'dendro', 'cryo', 'geo'];

interface Overrides {
  excludeNamePatterns: string[];
  excludeNames: string[];
  /** paimon.moe のキャラIDを手動で指定する（自動で対応づけられない場合） */
  bannerIds: Record<string, string>;
  readings: Record<string, string[]>;
  aliases: Record<string, string[]>;
}

interface FilterValue {
  values: string[];
  value_types: { value: string; enum_string: string; icon: string }[];
}

interface ListEntry {
  entry_page_id: string;
  name: string;
  icon_url: string;
  filter_values: Record<string, FilterValue | undefined>;
}

interface BaseInfoItem {
  key: string;
  value: string[];
}

function headers(lang: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-rpc-language': lang,
    'x-rpc-wiki_app': 'genshin',
    Origin: 'https://wiki.hoyolab.com',
    Referer: 'https://wiki.hoyolab.com/',
    'User-Agent': 'Mozilla/5.0 (compatible; genshin-quiz-data-updater)',
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api<T>(path: string, lang: string, body?: unknown, attempt = 1): Promise<T> {
  try {
    const res = await fetch(`${API}/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: headers(lang),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { retcode: number; message: string; data: T };
    if (json.retcode !== 0) throw new Error(`retcode ${json.retcode}: ${json.message}`);
    return json.data;
  } catch (e) {
    if (attempt >= 3) throw new Error(`${path} の取得に失敗しました: ${(e as Error).message}`);
    await sleep(1000 * attempt);
    return api<T>(path, lang, body, attempt + 1);
  }
}

async function fetchList(lang: string): Promise<ListEntry[]> {
  const all: ListEntry[] = [];
  for (let page = 1; ; page++) {
    const data = await api<{ list: ListEntry[]; total: number }>('get_entry_page_list', lang, {
      filters: [],
      menu_id: CHARACTER_MENU_ID,
      page_num: page,
      page_size: PAGE_SIZE,
      use_es: true,
    });
    all.push(...data.list);
    if (data.list.length < PAGE_SIZE || all.length >= data.total) break;
    await sleep(300);
  }
  return all;
}

async function fetchBaseInfo(id: string): Promise<Map<string, string>> {
  const data = await api<{
    page: { modules: { components: { component_id: string; data: string }[] }[] };
  }>(`entry_page?entry_page_id=${id}`, 'ja-jp');
  const info = new Map<string, string>();
  for (const mod of data.page.modules) {
    for (const comp of mod.components) {
      if (comp.component_id !== 'baseInfo' || !comp.data) continue;
      const list = (JSON.parse(comp.data) as { list: BaseInfoItem[] }).list;
      for (const item of list) info.set(item.key, item.value.join(''));
    }
  }
  return info;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

const RUBY_RE = /<custom-ruby data-ruby="([^"]*)"[^>]*>(?:<\/custom-ruby>)?/g;

/** ルビ付きHTMLを「本文」と「読み」の2通りのプレーンテキストにする */
function parseRuby(html: string): { text: string; reading: string } {
  const pick = (useRuby: boolean) =>
    decodeEntities(
      html
        .replace(RUBY_RE, (_, ruby: string) => {
          const parts = ruby.split('|');
          let out = '';
          for (let i = 0; i < parts.length - 1; i += 2) {
            out += useRuby && parts[i + 1] ? parts[i + 1] : parts[i];
          }
          return out;
        })
        .replace(/<[^>]+>/g, ''),
    ).trim();
  return { text: pick(false), reading: pick(true) };
}

const plain = (html: string | undefined) => (html ? parseRuby(html).text : '');

/** 「—」「なし」などは空扱い */
function meaningful(s: string): string {
  return /^[—\-－ー\s]*$/.test(s) ? '' : s;
}

function toHiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

const hasKanji = (s: string) => /[一-鿿々]/.test(s);

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const now = new Date();
  const overrides = JSON.parse(await readFile(OVERRIDES_FILE, 'utf8')) as Overrides;
  const previous: CharacterData | null = (await exists(DATA_FILE))
    ? JSON.parse(await readFile(DATA_FILE, 'utf8'))
    : null;
  const prevById = new Map(previous?.characters.map((c) => [c.id, c]) ?? []);

  console.log('一覧を取得中…');
  const [jaList, enList] = [await fetchList('ja-jp'), await fetchList('en-us')];
  const enNames = new Map(enList.map((e) => [e.entry_page_id, e.name]));
  console.log(`HoYoWiki 上のキャラクター: ${jaList.length} 件`);

  console.log('祈願データ（paimon.moe）を取得中…');
  const bannerData = await fetchBanners(now);
  const resolveBannerId = bannerData.ok ? makeIdResolver(bannerData.banners) : null;

  const excludePatterns = overrides.excludeNamePatterns.map((p) => new RegExp(p));
  const skipped: string[] = [];
  const characters: Character[] = [];
  const needsReading: string[] = [];
  const noBannerMatch: string[] = [];

  for (const entry of jaList) {
    const { name } = entry;
    if (excludePatterns.some((re) => re.test(name)) || overrides.excludeNames.includes(name)) {
      skipped.push(`${name}（除外設定）`);
      continue;
    }
    const fv = entry.filter_values;
    const element = fv.character_vision?.value_types[0]?.enum_string as Element | undefined;
    const weapon = fv.character_weapon?.values[0];
    const region = fv.character_region?.values[0] ?? '';
    const rarity = Number(fv.character_rarity?.value_types[0]?.enum_string);

    const info = await fetchBaseInfo(entry.entry_page_id);
    await sleep(150);
    const version = meaningful(plain(info.get('実装バージョン')));

    // 実装バージョン・武器・レア度が揃っていないものは未実装（予告段階）とみなす
    if (!element || !ELEMENTS.includes(element) || !weapon || !version || !(rarity === 4 || rarity === 5)) {
      skipped.push(`${name}（情報不足のため未実装扱い）`);
      continue;
    }

    const id = entry.entry_page_id;
    const nameField = info.get('和名 / 英名') ?? '';
    const slash = nameField.lastIndexOf(' / ');
    const jaHtml = slash >= 0 ? nameField.slice(0, slash) : nameField;
    const nameEn = (slash >= 0 ? plain(nameField.slice(slash + 3)) : '') || enNames.get(id) || '';
    const order = versionOrder(version);

    // 実装日: 祈願データがあれば「祈願（またはそのバージョン）が始まっている」ことを収録の条件にする
    let releaseDate = prevById.get(id)?.releaseDate ?? '';
    if (bannerData.ok && resolveBannerId) {
      const bannerId = resolveBannerId(nameEn, overrides.bannerIds[name]);
      if (!bannerId) noBannerMatch.push(name);
      const date = releaseDateOf(bannerData.banners, order.toFixed(1), bannerId);
      if (!date || date > now) {
        skipped.push(`${name}（祈願の開始前のため未実装扱い）`);
        continue;
      }
      releaseDate = toJstDate(date);
    }

    const ruby = parseRuby(jaHtml);
    const readings = new Set<string>();
    if (ruby.reading && ruby.reading !== ruby.text) readings.add(toHiragana(ruby.reading));
    for (const r of overrides.readings[name] ?? []) readings.add(r);
    if (hasKanji(name) && readings.size === 0) needsReading.push(name);

    // 画像が差し替わったらファイル名も変わるようにする（ブラウザのキャッシュ対策）
    const iconHash = createHash('sha1').update(entry.icon_url).digest('hex').slice(0, 8);

    characters.push({
      id,
      name,
      nameEn,
      readings: [...readings],
      aliases: overrides.aliases[name] ?? [],
      element,
      weapon,
      region,
      rarity: rarity as 4 | 5,
      version,
      versionOrder: order,
      releaseDate,
      birthday: meaningful(plain(info.get('誕生日'))),
      cv: meaningful(plain(info.get('日本語 CV'))),
      affiliation: meaningful(plain(info.get('所属'))),
      image: `characters/${id}-${iconHash}.webp`,
      iconSource: entry.icon_url,
    });
  }

  // 取得に失敗して件数が激減した場合は既存データを壊さない
  if (characters.length < 50 || (previous && characters.length < previous.characters.length * 0.9)) {
    throw new Error(
      `取得件数が少なすぎます（${characters.length} 件 / 前回 ${previous?.characters.length ?? 0} 件）。データは更新しません。`,
    );
  }

  characters.sort((a, b) => ELEMENTS.indexOf(a.element) - ELEMENTS.indexOf(b.element) || compareRelease(a, b));

  const unchanged =
    previous && JSON.stringify(previous.characters) === JSON.stringify(characters);
  const data: CharacterData = {
    updatedAt: unchanged ? (previous?.updatedAt ?? '') : now.toISOString(),
    source: 'HoYoWiki (wiki.hoyolab.com) / paimon.moe',
    characters,
  };
  await mkdir(dirname(DATA_FILE), { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(data, null, 2) + '\n');

  const added = characters.filter((c) => !prevById.has(c.id));
  const removed = [...prevById.values()].filter((p) => !characters.some((c) => c.id === p.id));

  const lines = [`収録キャラクター: ${characters.length} 人`];
  if (previous) {
    lines.push(
      `追加: ${added.map((c) => c.name).join('、') || 'なし'}`,
      `削除: ${removed.map((c) => c.name).join('、') || 'なし'}`,
    );
  }
  lines.push(`対象外: ${skipped.join('、') || 'なし'}`);
  if (!bannerData.ok) {
    lines.push(`⚠️ 祈願データ（paimon.moe）を使えませんでした: ${bannerData.reason}。実装日は前回の値のままで、収録の判定は HoYoWiki の実装バージョンだけで行いました。`);
  } else if (noBannerMatch.length) {
    lines.push(`祈願データと対応づけられなかったキャラ（配布・初期キャラなら正常。実装日はバージョンの開始日で代用）: ${noBannerMatch.join('、')}`);
  }
  if (needsReading.length) {
    lines.push(
      `⚠️ 読みが取得できなかった漢字名（data/overrides.json の readings に追加すると読みでも回答可）: ${needsReading.join('、')}`,
    );
  }
  console.log('\n' + lines.join('\n'));

  // GitHub Actions 用の出力
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `## HoYoWiki データ更新\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
  }
  if (process.env.GITHUB_OUTPUT) {
    // コミットメッセージに追加・削除したキャラを載せる
    const changes = [
      added.length ? `追加: ${added.map((c) => c.name).join('、')}` : '',
      removed.length ? `削除: ${removed.map((c) => c.name).join('、')}` : '',
    ].filter(Boolean);
    await appendFile(process.env.GITHUB_OUTPUT, `changes=${changes.join(' / ')}\n`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
