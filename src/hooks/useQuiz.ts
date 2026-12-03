import { useCallback, useEffect, useMemo, useReducer, useState } from 'react';
import type { Character } from '../types.ts';
import { buildAnswerIndex, findCharacters, isPartOfName, isStartOfOtherAnswer } from '../lib/answers.ts';
import type { HintKey } from '../lib/meta.ts';
import { clearProgress, loadProgress, saveProgress, updateBest } from '../lib/storage.ts';

type Status = 'playing' | 'gaveUp' | 'cleared';

interface State {
  solved: string[];
  hints: Record<string, HintKey[]>;
  status: Status;
  elapsedBefore: number;
  runningSince: number | null;
}

type Action =
  | { type: 'start'; now: number }
  | { type: 'pause'; now: number }
  | { type: 'solve'; ids: string[]; now: number; total: number }
  | { type: 'hint'; id: string; key: HintKey }
  | { type: 'giveUp'; now: number }
  | { type: 'restart' };

const stopClock = (s: State, now: number) =>
  s.runningSince === null ? s.elapsedBefore : s.elapsedBefore + (now - s.runningSince);

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'start':
      if (state.status !== 'playing' || state.runningSince !== null) return state;
      return { ...state, runningSince: action.now };
    case 'pause':
      if (state.runningSince === null) return state;
      return { ...state, elapsedBefore: stopClock(state, action.now), runningSince: null };
    case 'solve': {
      if (state.status !== 'playing') return state;
      const solved = [...state.solved, ...action.ids.filter((id) => !state.solved.includes(id))];
      if (solved.length < action.total) {
        return { ...state, solved, runningSince: state.runningSince ?? action.now };
      }
      return { ...state, solved, status: 'cleared', elapsedBefore: stopClock(state, action.now), runningSince: null };
    }
    case 'hint': {
      const used = state.hints[action.id] ?? [];
      if (used.includes(action.key)) return state;
      return { ...state, hints: { ...state.hints, [action.id]: [...used, action.key] } };
    }
    case 'giveUp':
      if (state.status !== 'playing') return state;
      return { ...state, status: 'gaveUp', elapsedBefore: stopClock(state, action.now), runningSince: null };
    case 'restart':
      return { solved: [], hints: {}, status: 'playing', elapsedBefore: 0, runningSince: null };
  }
}

export type AnswerResult =
  | { kind: 'correct'; characters: Character[] }
  | { kind: 'already'; characters: Character[] }
  | { kind: 'wrong' }
  | { kind: 'partial' }
  | { kind: 'empty' };

export function useQuiz(characters: Character[]) {
  const byId = useMemo(() => new Map(characters.map((c) => [c.id, c])), [characters]);
  const index = useMemo(() => buildAnswerIndex(characters), [characters]);
  const total = characters.length;

  const [state, dispatch] = useReducer(reducer, undefined, (): State => {
    const saved = loadProgress(new Set(byId.keys()));
    return { ...saved, elapsedBefore: saved.elapsedMs, runningSince: null };
  });

  // 表示用の時計（1秒ごとに再描画）
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (state.runningSince === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state.runningSince]);
  const elapsedMs = stopClock(state, Math.max(now, state.runningSince ?? 0));

  // 進捗の保存（回答・ヒント・状態の変化時と、ページを離れるとき）
  useEffect(() => {
    const persist = () =>
      saveProgress({
        solved: state.solved,
        hints: state.hints,
        status: state.status,
        elapsedMs: stopClock(state, Date.now()),
      });
    persist();
    window.addEventListener('pagehide', persist);
    document.addEventListener('visibilitychange', persist);
    return () => {
      window.removeEventListener('pagehide', persist);
      document.removeEventListener('visibilitychange', persist);
    };
  }, [state]);

  const hintCount = useMemo(
    () => Object.values(state.hints).reduce((sum, keys) => sum + keys.length, 0),
    [state.hints],
  );

  // 終了時に自己ベストを記録
  const [isNewBest, setIsNewBest] = useState(false);
  useEffect(() => {
    if (state.status === 'playing') {
      setIsNewBest(false);
      return;
    }
    setIsNewBest(
      updateBest({
        solved: state.solved.length,
        total,
        timeMs: state.elapsedBefore,
        hints: hintCount,
        date: new Date().toISOString(),
      }),
    );
    // 終了した瞬間だけ記録すればよい
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status]);

  const start = useCallback(() => dispatch({ type: 'start', now: Date.now() }), []);
  /** タイマーを止める（次に入力欄を触ると再開する） */
  const pause = useCallback(() => dispatch({ type: 'pause', now: Date.now() }), []);

  /** 入力を判定する。commit=false のときは正解した場合だけ反映（入力中の自動判定用） */
  const answer = useCallback(
    (input: string, commit: boolean): AnswerResult => {
      if (!input.trim()) return { kind: 'empty' };
      const ids = findCharacters(index, input);
      const fresh = ids.filter((id) => !state.solved.includes(id));
      // 入力中（commit=false）は、まだ答えていない別キャラの名前の途中なら待つ（Enter で決定できる）
      if (!commit && fresh.length > 0 && isStartOfOtherAnswer(index, input, new Set([...state.solved, ...fresh]))) {
        return { kind: 'empty' };
      }
      if (fresh.length > 0 && state.status === 'playing') {
        dispatch({ type: 'solve', ids: fresh, now: Date.now(), total });
        return { kind: 'correct', characters: fresh.map((id) => byId.get(id)!) };
      }
      if (!commit) return { kind: 'empty' };
      if (ids.length > 0) return { kind: 'already', characters: ids.map((id) => byId.get(id)!) };
      if (isPartOfName(index, input)) return { kind: 'partial' };
      return { kind: 'wrong' };
    },
    [index, state.solved, state.status, total, byId],
  );

  const takeHint = useCallback((id: string, key: HintKey) => dispatch({ type: 'hint', id, key }), []);
  const giveUp = useCallback(() => dispatch({ type: 'giveUp', now: Date.now() }), []);
  const restart = useCallback(() => {
    clearProgress();
    dispatch({ type: 'restart' });
  }, []);

  return {
    total,
    solved: state.solved,
    solvedSet: useMemo(() => new Set(state.solved), [state.solved]),
    hints: state.hints,
    hintCount,
    status: state.status,
    elapsedMs,
    isNewBest,
    start,
    pause,
    answer,
    takeHint,
    giveUp,
    restart,
  };
}

export type Quiz = ReturnType<typeof useQuiz>;
