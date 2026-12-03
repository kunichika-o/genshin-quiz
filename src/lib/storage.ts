import { GROUP_OPTIONS, SUB_OPTIONS, ZUKAN_SUB_OPTIONS, type GroupBy, type HintKey, type SubHint, type ZukanSub } from './meta.ts';

/** 進捗はキャラクターIDで保存するので、キャラが追加されても壊れない */
export interface SavedProgress {
  solved: string[];
  hints: Record<string, HintKey[]>;
  elapsedMs: number;
  status: 'playing' | 'gaveUp' | 'cleared';
  /** 1人目を正解したあとに図鑑を開いたか */
  zukanUsed: boolean;
}

export interface BestRecord {
  solved: number;
  total: number;
  timeMs: number;
  hints: number;
  date: string;
}

const PROGRESS_KEY = 'genshin-quiz:progress:v2';
const BEST_KEY = 'genshin-quiz:best:v2';
const SETTINGS_KEY = 'genshin-quiz:settings:v2';

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // プライベートモードなどで保存できなくても遊べるようにする
  }
}

export function loadProgress(validIds: Set<string>): SavedProgress {
  const saved = read<Partial<SavedProgress>>(PROGRESS_KEY);
  const solved = Array.isArray(saved?.solved) ? saved.solved.filter((id) => validIds.has(id)) : [];
  const hints: Record<string, HintKey[]> = {};
  for (const [id, keys] of Object.entries(saved?.hints ?? {})) {
    if (validIds.has(id) && Array.isArray(keys)) hints[id] = keys;
  }
  const elapsedMs =
    typeof saved?.elapsedMs === 'number' && saved.elapsedMs >= 0 ? saved.elapsedMs : 0;
  // 「全問正解」は保存値ではなく現在の収録数から判定する。
  // 新キャラが追加されていれば、以前クリアした人も続きから遊べる
  let status = saved?.status === 'gaveUp' ? 'gaveUp' : 'playing';
  if (status === 'playing' && solved.length === validIds.size && validIds.size > 0) status = 'cleared';
  const zukanUsed = saved?.zukanUsed === true;
  return { solved, hints, elapsedMs, status: status as SavedProgress['status'], zukanUsed };
}

export const saveProgress = (p: SavedProgress) => write(PROGRESS_KEY, p);
export const clearProgress = () => write(PROGRESS_KEY, null);

export const loadBest = () => read<BestRecord>(BEST_KEY);

/** より多く正解、同数なら短いタイムを自己ベストとする。更新したら true */
export function updateBest(record: BestRecord): boolean {
  const best = loadBest();
  const better =
    !best ||
    record.solved > best.solved ||
    (record.solved === best.solved && record.timeMs < best.timeMs);
  if (better) write(BEST_KEY, record);
  return better;
}

export interface Settings {
  groupBy: GroupBy;
  sub: SubHint;
  sound: boolean;
  /** 効果音の音量（0〜1） */
  volume: number;
  /** 図鑑モードの小分け */
  zukanSub: ZukanSub;
}

export function loadSettings(): Settings {
  const saved = read<Partial<Settings>>(SETTINGS_KEY);
  const groupBy = GROUP_OPTIONS.some((o) => o.key === saved?.groupBy) ? saved!.groupBy! : 'element';
  const sub = SUB_OPTIONS.some((o) => o.key === saved?.sub) ? saved!.sub! : 'element';
  // 効果音は初期状態ではオフ
  const sound = typeof saved?.sound === 'boolean' ? saved.sound : false;
  const volume = typeof saved?.volume === 'number' && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : 0.5;
  const zukanSub = ZUKAN_SUB_OPTIONS.some((o) => o.key === saved?.zukanSub) ? saved!.zukanSub! : 'none';
  return { groupBy, sub, sound, volume, zukanSub };
}
export const saveSettings = (s: Settings) => write(SETTINGS_KEY, s);
