// ゲームロジックの公開の入口である。
export { createGame, getOptions, applyMove, isGameOver, DEFAULT_DATA } from './engine';
export { finalScores } from './scoring';
export { viewFor, type PlayerView, type PublicPlayer, type PrivateInfo } from './view';
export {
  overlay,
  roadCells,
  cardCells,
  intakePairs,
  fitCells,
  scoreNow,
  contractStatus,
  planCost,
  standingPitfalls,
  optionPitfalls,
  type ContractStatus,
  type Pitfall,
  type PitfallCode,
} from './queries';
export { createRecord, stateOfRecord, recordMove, type ReplayRecord, type RecordedMove } from './record';
export { evaluateContract, evaluateContractKey, type ContractEvaluation } from './contracts';
export { meetsCondition, meetsPlacement, meetsPreference } from './conditions';
export { replay, isCheckpoint, undoLast } from './history';
export { targetOf, optionIdOf, type Target, type ButtonName } from './targets';
export { labelOf } from './labels';
export { explain } from './explain';
export { generateBoard, validateBoard } from './board';
export { cellName, parseCell, neighbors } from './cells';
export type * from './types';
export {
  CATEGORY_NAME,
  CATEGORY_LETTER,
  TRAIT_NAME,
  TENANT_TYPE_NAME,
  PHASE_NAME,
  PENDING_NAME,
  seatName,
  cardDef,
  tenantDef,
  contractDef,
  cardSummary,
  tenantSummary,
  eventText,
  displayEvents,
} from './text';
