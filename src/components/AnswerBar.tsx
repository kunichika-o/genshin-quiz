import { forwardRef, useRef, useState, type FormEvent } from 'react';
import type { Quiz } from '../hooks/useQuiz.ts';
import { elementOf } from '../lib/meta.ts';
import { formatTime, percent } from '../lib/format.ts';

type Message = { tone: 'info' | 'correct' | 'wrong'; text: string };

const INITIAL: Message = {
  tone: 'info',
  text: 'フルネームで答えよう（正式名・ひらがな読み・英語名のどれでもOK）。',
};

interface Props {
  quiz: Quiz;
  onCorrect: (ids: string[]) => void;
  onWrong: () => void;
  onAlready: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  volume: number;
  onVolumeChange: (v: number) => void;
  /** 音量を決めたとき（スライダーを離したとき）に確認の音を鳴らす */
  onVolumeCommit: () => void;
}

export const AnswerBar = forwardRef<HTMLInputElement, Props>(function AnswerBar(
  { quiz, onCorrect, onWrong, onAlready, soundOn, onToggleSound, volume, onVolumeChange, onVolumeCommit },
  ref,
) {
  const [value, setValue] = useState('');
  const [composing, setComposing] = useState(false);
  const [message, setMessage] = useState<Message>(INITIAL);
  const [shaking, setShaking] = useState(false);
  const compositionEndAt = useRef(0);
  const playing = quiz.status === 'playing';

  function judge(input: string, commit: boolean) {
    const result = quiz.answer(input, commit);
    if (result.kind === 'correct') {
      const names = result.characters.map((c) => `${c.name}（${elementOf(c.element).label}）`).join('、');
      setMessage({ tone: 'correct', text: `正解！ ${names}` });
      setValue('');
      onCorrect(result.characters.map((c) => c.id));
    } else if (result.kind === 'already') {
      setMessage({ tone: 'info', text: `${result.characters.map((c) => c.name).join('、')} は回答済みです。` });
      setValue('');
      onAlready();
    } else if (result.kind === 'partial') {
      setMessage({ tone: 'wrong', text: `「${input.trim()}」は名前の一部です。フルネームで入力してください。` });
      setShaking(true);
      onWrong();
    } else if (result.kind === 'wrong') {
      setMessage({ tone: 'wrong', text: `「${input.trim()}」は見つかりませんでした。` });
      setShaking(true);
      onWrong();
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Safari では IME 確定の Enter でもフォーム送信が起きるので、確定直後の送信は無視する
    if (Date.now() - compositionEndAt.current < 80) return;
    if (playing) judge(value, true);
  }

  const statusText =
    quiz.status === 'cleared'
      ? '全員正解！おめでとうございます 🎉'
      : quiz.status === 'gaveUp'
        ? 'ギブアップしました。答えを表示しています。'
        : null;

  return (
    <section className="answer-bar" aria-label="回答欄">
      <div className="stats">
        <span className="stat-count">
          <strong>{quiz.solved.length}</strong> / {quiz.total}
        </span>
        <span className="stat-sub stat-remaining">残り {quiz.total - quiz.solved.length}</span>
        <span className="stat-sub" aria-label="経過時間">
          ⏱ {formatTime(quiz.elapsedMs)}
        </span>
        <span className="stat-sub">ヒント {quiz.hintCount}</span>
        <span className="sound-controls">
          <button
            type="button"
            className="sound-toggle"
            onClick={onToggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? '効果音をオフにする' : '効果音をオンにする'}
            title={soundOn ? '効果音: オン' : '効果音: オフ'}
          >
            {soundOn ? '🔊' : '🔇'}
          </button>
          {soundOn && (
            <input
              type="range"
              className="volume"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              aria-label="効果音の音量"
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              onPointerUp={onVolumeCommit}
              onKeyUp={onVolumeCommit}
            />
          )}
        </span>
      </div>
      <div className="progress" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${percent(quiz.solved.length, quiz.total)}%` }} />
      </div>
      <form className="answer-form" onSubmit={onSubmit}>
        <input
          ref={ref}
          className={shaking ? 'shake' : undefined}
          onAnimationEnd={() => setShaking(false)}
          value={value}
          disabled={!playing}
          placeholder={playing ? 'キャラクター名を入力' : '終了しました'}
          aria-label="キャラクター名"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="done"
          onFocus={quiz.start}
          onChange={(e) => {
            setValue(e.target.value);
            quiz.start();
            // 入力中（IME変換中を除く）に正解と一致したら自動で回答する
            if (!composing && !(e.nativeEvent as InputEvent).isComposing) judge(e.target.value, false);
          }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(e) => {
            setComposing(false);
            compositionEndAt.current = Date.now();
            judge(e.currentTarget.value, false);
          }}
        />
        <button type="submit" disabled={!playing}>
          回答
        </button>
      </form>
      <p className={`message ${statusText ? 'info' : message.tone}`} aria-live="polite">
        {statusText ?? message.text}
      </p>
    </section>
  );
});
