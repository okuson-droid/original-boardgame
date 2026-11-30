// 対局の再生と、手の取り消しである。
import { applyMove, createGame } from './engine';
import type { GameConfig, GameState } from './types';

/** シードと手の列から対局を再生する。 */
export const replay = (config: GameConfig, seed: number, moves: readonly string[]): GameState =>
  moves.reduce((state, move) => applyMove(state, move), createGame(config, seed));

/**
 * before から after への1手がチェックポイントか。チェックポイントは取り消せない。
 * 乱数の消費、非公開情報の公開(山札・入居者の山・公募の山から引くこと、着工の宣言の公開)、
 * 選択権が他の席に移ること、フェイズ(ラウンドを含む)の変化である。
 */
export const isCheckpoint = (before: GameState, after: GameState): boolean =>
  before.rng.s !== after.rng.s ||
  before.cardDeck.length !== after.cardDeck.length ||
  before.tenantDeck.length !== after.tenantDeck.length ||
  before.contractDeck.length !== after.contractDeck.length ||
  before.phase !== after.phase ||
  before.round !== after.round ||
  (before.pending?.player ?? -1) !== (after.pending?.player ?? -1);

/**
 * 最後の1手を取り消した手の列を返す。最後の1手がチェックポイントなら取り消せず、null を返す。
 */
export const undoLast = (config: GameConfig, seed: number, moves: readonly string[]): string[] | null => {
  if (moves.length === 0) return null;
  const rest = moves.slice(0, -1);
  const before = replay(config, seed, rest);
  const last = moves[moves.length - 1] as string;
  const after = applyMove(before, last);
  return isCheckpoint(before, after) ? null : rest;
};
