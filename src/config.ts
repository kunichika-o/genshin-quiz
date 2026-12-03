/**
 * キャラクター画像を表示するか。VITE_SHOW_IMAGES=false でビルドすると画像なしになる。
 * GitHub Actions ではリポジトリ変数 SHOW_IMAGES で切り替える（README 参照）。
 */
export const SHOW_IMAGES: boolean = import.meta.env.VITE_SHOW_IMAGES !== 'false';
