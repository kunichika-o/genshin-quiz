/**
 * src/data/characters.json に載っているキャラクターのアイコンを取得し、
 * 192px の WebP に変換して public/characters/ に保存する。
 * 画像はリポジトリには入れない（.gitignore 済み）。GitHub Actions がデプロイのたびに実行する。
 *
 *   npm run fetch-images
 */
import { mkdir, readdir, readFile, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { CharacterData } from '../src/types.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA_FILE = join(ROOT, 'src/data/characters.json');
const IMAGE_DIR = join(ROOT, 'public/characters');
const USER_AGENT = 'Mozilla/5.0 (compatible; genshin-quiz-data-updater)';
const CONCURRENCY = 4;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function download(url: string, dest: string, attempt = 1): Promise<void> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !type.startsWith('image/')) throw new Error(`HTTP ${res.status} ${type}`);
    const buf = Buffer.from(await res.arrayBuffer());
    // 配信元によって PNG だったり大きさが違ったりするので、手元で揃える
    await sharp(buf).resize(192, 192, { fit: 'cover', position: 'top' }).webp({ quality: 82 }).toFile(dest);
  } catch (e) {
    if (attempt >= 3) throw new Error(`${url} (${(e as Error).message})`);
    await sleep(1000 * attempt);
    return download(url, dest, attempt + 1);
  }
}

async function main() {
  const { characters } = JSON.parse(await readFile(DATA_FILE, 'utf8')) as CharacterData;
  await mkdir(IMAGE_DIR, { recursive: true });

  const existing = new Set((await readdir(IMAGE_DIR)).filter((f) => f.endsWith('.webp')));
  const wanted = new Set(characters.map((c) => basename(c.image)));

  // 使われなくなった画像を削除
  for (const file of existing) {
    if (!wanted.has(file)) await unlink(join(IMAGE_DIR, file));
  }

  const todo = characters.filter((c) => !existing.has(basename(c.image)));
  const failed: string[] = [];
  let done = 0;
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        try {
          await download(c.iconSource, join(IMAGE_DIR, basename(c.image)));
          done++;
        } catch (e) {
          failed.push(`${c.name}: ${(e as Error).message}`);
        }
        await sleep(100);
      }
    }),
  );

  console.log(`画像: ${characters.length} 人中 ${done} 件を新しく取得（既存 ${characters.length - todo.length} 件）`);
  if (failed.length) {
    // 1〜2枚取れなくてもサイトは名前だけで表示できるので、警告にとどめる
    console.warn(`⚠️ 取得できなかった画像 ${failed.length} 件:\n  ${failed.join('\n  ')}`);
    if (failed.length > characters.length * 0.2) {
      console.error('取得失敗が多すぎるため中断します。');
      process.exit(1);
    }
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
