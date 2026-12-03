import { useState } from 'react';
import type { Character } from '../types.ts';
import { SHOW_IMAGES } from '../config.ts';

interface Props {
  character: Character;
  className?: string;
}

/** キャラクター画像。画像なしモードや読み込み失敗時は名前の1文字目を表示する */
export function CharacterImage({ character: c, className }: Props) {
  const [failed, setFailed] = useState(false);
  if (!SHOW_IMAGES || failed) {
    return (
      <span className={`char-fallback ${className ?? ''}`} aria-hidden="true">
        {c.name[0]}
      </span>
    );
  }
  return (
    <img
      className={className}
      src={import.meta.env.BASE_URL + c.image}
      alt=""
      loading="lazy"
      decoding="async"
      width={192}
      height={192}
      onError={() => setFailed(true)}
    />
  );
}
