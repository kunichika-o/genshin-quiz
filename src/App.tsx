import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import data from './data/characters.json';
import type { Character, CharacterData } from './types.ts';
import { useQuiz } from './hooks/useQuiz.ts';
import {
  GROUP_OPTIONS,
  SUB_OPTIONS,
  ZUKAN_SUB_OPTIONS,
  groupCharacters,
  visibleHints,
  type GroupBy,
  type SubHint,
  type ZukanSub,
} from './lib/meta.ts';
import { formatDate } from './lib/format.ts';
import { loadSettings, saveSettings } from './lib/storage.ts';
import { SHOW_IMAGES } from './config.ts';
import { playAlready, playClear, playComplete, playCorrect, playWrong, setSoundEnabled, setSoundVolume } from './lib/sound.ts';
import { AnswerBar } from './components/AnswerBar.tsx';
import { CharacterGrid } from './components/CharacterGrid.tsx';
import { CharacterDialog } from './components/CharacterDialog.tsx';
import { ResultDialog } from './components/ResultDialog.tsx';

const { characters, updatedAt } = data as CharacterData;

export default function App() {
  const quiz = useQuiz(characters);
  const inputRef = useRef<HTMLInputElement>(null);
  const [groupBy, setGroupBy] = useState<GroupBy>(() => loadSettings().groupBy);
  const [sub, setSub] = useState<SubHint>(() => loadSettings().sub);
  const [soundOn, setSoundOn] = useState(() => loadSettings().sound);
  const [volume, setVolume] = useState(() => loadSettings().volume);
  // クイズと図鑑（全キャラを眺めるモード）。毎回クイズから始める
  const [mode, setMode] = useState<'quiz' | 'zukan'>('quiz');
  const [zukanSub, setZukanSub] = useState<ZukanSub>(() => loadSettings().zukanSub);
  const visible = useMemo(() => visibleHints(groupBy, sub), [groupBy, sub]);
  const [unsolvedOnly, setUnsolvedOnly] = useState(false);
  const [selected, setSelected] = useState<Character | null>(null);
  const [resultOpen, setResultOpen] = useState(false);
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());

  const groups = useMemo(() => groupCharacters(characters, groupBy), [groupBy]);
  // 図鑑: 並びの各グループを、さらに小分けする（並びと同じ分け方は選べない）
  const zukanSubOptions = ZUKAN_SUB_OPTIONS.filter((o) => o.key !== groupBy);
  const effectiveZukanSub: ZukanSub = zukanSub === groupBy ? 'none' : zukanSub;
  const zukanGroups = useMemo(
    () =>
      effectiveZukanSub === 'none'
        ? groups
        : groups.map((g) => ({ ...g, children: groupCharacters(g.characters, effectiveZukanSub) })),
    [groups, effectiveZukanSub],
  );
  const revealed = quiz.status === 'gaveUp';

  // 図鑑のプロフィールで前後に移動するための順番（画面の並びどおり。端まで行くと反対側へ）
  const zukanOrder = useMemo(
    () => zukanGroups.flatMap((g) => (g.children ? g.children.flatMap((child) => child.characters) : g.characters)),
    [zukanGroups],
  );
  const zukanIndex = mode === 'zukan' && selected ? zukanOrder.findIndex((c) => c.id === selected.id) : -1;
  const zukanNav =
    zukanIndex >= 0
      ? {
          index: zukanIndex,
          total: zukanOrder.length,
          prev: zukanOrder[(zukanIndex - 1 + zukanOrder.length) % zukanOrder.length],
          next: zukanOrder[(zukanIndex + 1) % zukanOrder.length],
          go: setSelected,
        }
      : undefined;

  useEffect(
    () => saveSettings({ groupBy, sub, sound: soundOn, volume, zukanSub }),
    [groupBy, sub, soundOn, volume, zukanSub],
  );
  useEffect(() => setSoundEnabled(soundOn), [soundOn]);
  useEffect(() => setSoundVolume(volume), [volume]);

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    // オンにしたら、今の音量で確認の音を鳴らす（ボタン操作の中なのでブラウザも音を許可する）
    if (next) playCorrect();
  }

  // 終了したら結果を表示
  const prevStatus = useRef(quiz.status);
  useEffect(() => {
    if (prevStatus.current === 'playing' && quiz.status !== 'playing') setResultOpen(true);
    prevStatus.current = quiz.status;
  }, [quiz.status]);

  const onCorrect = useCallback(
    (ids: string[]) => {
      setFlashIds(new Set(ids));
      setTimeout(() => setFlashIds(new Set()), 1200);
      // 効果音: 全員正解 > 表示中のグループが揃った > 通常の正解
      const after = new Set([...quiz.solvedSet, ...ids]);
      if (after.size >= quiz.total) playClear();
      else if (groups.some((g) => g.characters.some((c) => ids.includes(c.id)) && g.characters.every((c) => after.has(c.id))))
        playComplete();
      else playCorrect();
    },
    [quiz.solvedSet, quiz.total, groups],
  );

  const closeCharacter = useCallback(() => {
    setSelected(null);
    if (quiz.status === 'playing') inputRef.current?.focus({ preventScroll: true });
  }, [quiz.status]);

  function giveUp() {
    if (confirm('ギブアップして答えを表示しますか？')) quiz.giveUp();
  }

  // タイマーはクイズ画面で遊んでいる間だけ進む: 図鑑を開いたら止め、クイズに戻ったらすぐ再開する
  const { openZukan, resume } = quiz;
  const prevMode = useRef(mode);
  useEffect(() => {
    if (mode === 'zukan') openZukan();
    else if (prevMode.current === 'zukan') resume();
    prevMode.current = mode;
  }, [mode, openZukan, resume]);

  // やり直すたびに回答欄を作り直して、前回のメッセージや入力を残さない
  const [session, setSession] = useState(0);

  function restart() {
    if (confirm('進捗をリセットして最初からやり直しますか？')) {
      quiz.restart();
      setResultOpen(false);
      setUnsolvedOnly(false);
      setSession((n) => n + 1);
    }
  }

  // やり直したら回答欄にカーソルを置く
  useEffect(() => {
    if (session > 0) inputRef.current?.focus({ preventScroll: true });
  }, [session]);

  return (
    <>
      <header className="hero">
        <p className="eyebrow">TEYVAT ROLL CALL</p>
        <h1>原神キャラ、何人言える？</h1>
        <p className="lead">
          プレイアブルキャラクター <strong>{quiz.total}人</strong> の名前を全部答えよう（旅人を除く）
        </p>
        <div className="mode-switch" role="group" aria-label="モード">
          <button type="button" aria-pressed={mode === 'quiz'} onClick={() => setMode('quiz')}>
            クイズ
          </button>
          <button type="button" aria-pressed={mode === 'zukan'} onClick={() => setMode('zukan')}>
            図鑑
          </button>
        </div>
      </header>

      <main>
        {mode === 'quiz' && (
          <AnswerBar
            key={session}
            ref={inputRef}
            quiz={quiz}
            onCorrect={onCorrect}
            onWrong={playWrong}
            onAlready={playAlready}
            soundOn={soundOn}
            onToggleSound={toggleSound}
            volume={volume}
            onVolumeChange={(v) => {
              setVolume(v);
              setSoundVolume(v);
            }}
            onVolumeCommit={playCorrect}
          />
        )}
        {mode === 'zukan' && (
          <p className="zukan-lead">全キャラクターを眺められます。カードを押すとプロフィールが見られます（クイズの進捗はそのままです）。</p>
        )}

        <div className="toolbar">
          <div className="toolbar-row">
            <span className="toolbar-label" id="label-group">並び</span>
            <div className="segmented" role="group" aria-labelledby="label-group">
              {GROUP_OPTIONS.map((o) => (
                <button key={o.key} type="button" aria-pressed={groupBy === o.key} onClick={() => setGroupBy(o.key)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          {mode === 'quiz' ? (
            <>
              <div className="toolbar-row">
                <span className="toolbar-label" id="label-sub">マスのヒント</span>
                <div className="segmented" role="group" aria-labelledby="label-sub">
                  {SUB_OPTIONS.map((o) => (
                    <button key={o.key} type="button" aria-pressed={sub === o.key} onClick={() => setSub(o.key)}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="toggle">
                <input type="checkbox" checked={unsolvedOnly} onChange={(e) => setUnsolvedOnly(e.target.checked)} />
                未回答だけ表示
              </label>
              <div className="toolbar-actions">
                <button type="button" className="btn" onClick={() => setResultOpen(true)}>
                  {quiz.status === 'playing' ? '途中結果' : '結果を見る'}
                </button>
                {quiz.status === 'playing' ? (
                  <button type="button" className="btn ghost" onClick={giveUp} disabled={quiz.solved.length === 0 && quiz.elapsedMs === 0}>
                    ギブアップ
                  </button>
                ) : null}
                <button type="button" className="btn ghost" onClick={restart}>
                  最初から
                </button>
              </div>
            </>
          ) : (
            <div className="toolbar-row">
              <span className="toolbar-label" id="label-zukan-sub">小分け</span>
              <div className="segmented" role="group" aria-labelledby="label-zukan-sub">
                {zukanSubOptions.map((o) => (
                  <button key={o.key} type="button" aria-pressed={effectiveZukanSub === o.key} onClick={() => setZukanSub(o.key)}>
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {mode === 'quiz' && (
          <p className="tip">「?」のマスを押すとヒント（武器種・地域・実装バージョンなど）を見られます。</p>
        )}

        <CharacterGrid
          groups={mode === 'zukan' ? zukanGroups : groups}
          solved={quiz.solvedSet}
          revealed={revealed}
          hints={quiz.hints}
          unsolvedOnly={unsolvedOnly}
          flashIds={flashIds}
          compact={groupBy === 'affiliation' && (mode === 'quiz' || effectiveZukanSub === 'none')}
          sub={sub}
          revealAll={mode === 'zukan'}
          onSelect={setSelected}
        />

        <section className="howto" aria-labelledby="howto-title">
          <h2 id="howto-title">遊び方</h2>
          <ul>
            <li>
              入力欄に原神のキャラクターの名前を<strong>フルネーム</strong>で入力し、Enter（または回答ボタン）を押すと、正解ならそのキャラのマスが開きます。正式名・ひらがな読み・英語名のどれでも回答できます（例:
              楓原万葉・かえではらかずは・Kaedehara Kazuha）。カタカナの名前はひらがなでもOKです。「万葉」のような名前の一部では正解になりません。
            </li>
            <li>「?」のマスを押すと、武器種・地域・実装バージョン・声優などのヒントを見られます。開いたヒントの数は結果に記録されます。</li>
            <li>
              「並び」と「マスのヒント」を切り替えると、難易度を変えられます。マスのヒントを「なし」にすると難しくなります。
            </li>
            <li>タイムは1人目を正解したときから計ります。進捗とタイムはこのブラウザに自動で保存され、結果は画像にして保存・共有できます。</li>
            <li>
              上の「図鑑」に切り替えると、全キャラクターを並び替えながら眺められます。図鑑を見ている間はタイマーが止まり、回答の途中で図鑑を見た場合は結果に「図鑑あり」と記録されます。
            </li>
          </ul>
        </section>
      </main>

      <footer className="footer">
        <p>
          本サイトは個人が制作した非公式のファンサイトです。HoYoverse（miHoYo）とは関係ありません。
          <br />
          キャラクター名・画像等の著作権は HoYoverse に帰属します。
          <br />© All rights reserved by miHoYo. Other properties belong to their respective owners.
        </p>
        <p>
          キャラクター情報{SHOW_IMAGES ? '・画像' : ''}の出典:{' '}
          <a href="https://wiki.hoyolab.com/pc/genshin/aggregate/character" target="_blank" rel="noopener noreferrer">
            HoYoWiki
          </a>
          （データ更新日: {formatDate(updatedAt)}）
          <br />
          実装日の出典:{' '}
          <a href="https://github.com/MadeBaruna/paimon-moe" target="_blank" rel="noopener noreferrer">
            paimon.moe
          </a>{' '}
          の祈願データ（MIT License）
        </p>
      </footer>

      <CharacterDialog
        character={selected}
        unveiled={selected ? mode === 'zukan' || quiz.solvedSet.has(selected.id) || revealed : false}
        usedHints={selected ? (quiz.hints[selected.id] ?? []) : []}
        visible={visible}
        canUseHints={quiz.status === 'playing'}
        onHint={quiz.takeHint}
        onClose={closeCharacter}
        nav={zukanNav}
      />
      <ResultDialog
        open={resultOpen}
        onClose={() => setResultOpen(false)}
        characters={characters}
        solved={quiz.solvedSet}
        status={quiz.status}
        elapsedMs={quiz.elapsedMs}
        hintCount={quiz.hintCount}
        zukanUsed={quiz.zukanUsed}
        isNewBest={quiz.isNewBest}
      />
    </>
  );
}
