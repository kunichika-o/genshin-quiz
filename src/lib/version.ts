const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };

function romanToInt(s: string): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = ROMAN[s[i]] ?? 0;
    const next = ROMAN[s[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return total;
}

/**
 * HoYoWiki の実装バージョン表記を並び替え用の数値にする。
 * "1.3" → 1.3 / "Luna IV" → 6.3（Luna I = 6.0 として数える）/ 不明 → NaN
 */
export function versionOrder(version: string): number {
  const v = version.trim();
  const num = v.match(/^(\d+)\.(\d+)/);
  if (num) return Number(num[1]) + Number(num[2]) / 10;
  const luna = v.match(/^Luna\s+([IVXL]+)$/i);
  if (luna) return 6 + (romanToInt(luna[1].toUpperCase()) - 1) / 10;
  return Number.NaN;
}

/** ヒント表示用のラベル */
export function versionLabel(version: string): string {
  return /^\d/.test(version) ? `Ver.${version}` : version;
}

/** 実装順の比較: バージョン → 実装日（祈願の開始日）→ HoYoWiki のページ番号 */
export function compareRelease(
  a: { versionOrder: number; releaseDate: string; id: string },
  b: { versionOrder: number; releaseDate: string; id: string },
): number {
  return (
    a.versionOrder - b.versionOrder ||
    (a.releaseDate || '9999').localeCompare(b.releaseDate || '9999') ||
    Number(a.id) - Number(b.id)
  );
}
