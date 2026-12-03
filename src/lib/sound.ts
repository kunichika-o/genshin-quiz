/**
 * 効果音。音声ファイルは使わず、Web Audio でその場で合成する（著作権のある素材を使わない）。
 * ブラウザは操作の前に音を鳴らせないので、AudioContext は最初に鳴らすときに作る。
 */

let ctx: AudioContext | null = null;
let enabled = false;
/** 0〜1 */
let volume = 0.5;

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

export function setSoundVolume(v: number): void {
  volume = Math.min(1, Math.max(0, v));
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

interface Note {
  freq: number;
  /** 開始までの秒数 */
  at: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
  /** 終わりの周波数（音程を滑らせるとき） */
  slideTo?: number;
}

function play(notes: Note[]): void {
  const ac = audio();
  if (!ac || volume <= 0) return;
  const now = ac.currentTime + 0.01;
  for (const n of notes) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = n.type ?? 'triangle';
    osc.frequency.setValueAtTime(n.freq, now + n.at);
    if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, now + n.at + n.duration);
    // 立ち上がりを短く、余韻を少し残す
    const peak = (n.volume ?? 1) * volume * 0.32;
    gain.gain.setValueAtTime(0.0001, now + n.at);
    gain.gain.exponentialRampToValueAtTime(peak, now + n.at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + n.at + n.duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(now + n.at);
    osc.stop(now + n.at + n.duration + 0.02);
  }
}

/** 正解: 明るい2音 */
export const playCorrect = () =>
  play([
    { freq: 880, at: 0, duration: 0.12 },
    { freq: 1318.5, at: 0.07, duration: 0.2 },
  ]);

/** 不正解: 低く控えめな音 */
export const playWrong = () =>
  play([{ freq: 220, slideTo: 150, at: 0, duration: 0.22, type: 'sine', volume: 1.3 }]);

/** 回答済み: 控えめな「ポン」 */
export const playAlready = () => play([{ freq: 587.3, at: 0, duration: 0.16, type: 'sine', volume: 0.8 }]);

/** グループ全員正解: 駆け上がる4音 */
export const playComplete = () =>
  play([1046.5, 1318.5, 1568, 2093].map((freq, i) => ({ freq, at: i * 0.07, duration: 0.22 })));

/** 全員正解: 短いファンファーレ */
export const playClear = () =>
  play([
    { freq: 523.3, at: 0, duration: 0.14 },
    { freq: 659.3, at: 0.13, duration: 0.14 },
    { freq: 784, at: 0.26, duration: 0.14 },
    { freq: 1046.5, at: 0.39, duration: 0.7 },
    { freq: 1318.5, at: 0.39, duration: 0.7, volume: 0.7 },
    { freq: 1568, at: 0.39, duration: 0.7, volume: 0.6 },
  ]);
