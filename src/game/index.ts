// ゲームロジックの公開の入口である。
export { createGame, getOptions, applyMove, isGameOver, DEFAULT_DATA } from './engine';
export { finalScores } from './scoring';
export { viewFor, type PlayerView, type PublicPlayer, type PrivateInfo } from './view';
export { overlay, roadCells, cardCells, intakePairs, scoreNow } from './queries';
export { replay, isCheckpoint, undoLast } from './history';
export { targetOf, optionIdOf, type Target, type ButtonName } from './targets';
export { labelOf } from './labels';
export { explain } from './explain';
export { generateBoard, validateBoard } from './board';
export { cellName, parseCell } from './cells';
export { NotImplementedError } from './conditions';
export type * from './types';
