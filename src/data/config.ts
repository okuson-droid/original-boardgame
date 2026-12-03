// rules.md v0.7 13章の調整用の数値である。
import type { BoardGenerationConstants, GameConstants, PlayerCount } from './types';

export const GAME_CONSTANTS = {
  playerCount: { min: 3, max: 4 },
  rounds: 8,
  actionPointsPerRound: 3,
  declareActionCost: 1,
  startingMoney: 8,
  baseIncome: 2,
  startingHandSize: 7,
  drawPerBuilding: 1,
  tenantsPerRoundPerPlayer: 1,
  recruitLimitPerPlayer: 2,
  previewRounds: 1,
  contractsPerGame: 8,
  contractsOpenAtStart: 2,
  contractRevealRounds: { min: 1, max: 6 },
  contractsRevealedPerRound: 1,
  contractPoints: 3,
  roadCost: 1,
  bridgeCost: 3,
  hillSurcharge: 1,
  redesignSurcharge: 1,
  evictionPremium: 3,
  moneyPerPoint: 3,
  boardSize: { 3: 9, 4: 10 },
  hillCells: { min: 4, max: 6 },
  monumentCells: { 3: 3, 4: 4 },
  minStationDistance: 5,
  noBuildingsNextToStation: true,
  rotateOrderEachRound: true,
  roadsConnectThroughBuildings: true,
  evictOnlyForBuildings: true,
  roadPointsMaxPerRoad: 2,
  evictOnlyEmpty: true,
  roadPointsOwnBuildingsOnly: true,
  redesignMaxDistance: 3,
  moneyPointsMax: 10,
  builderIntakeNewOnly: true,
  extraActionCost: 6,
  swapActionCost: 0,
} as const satisfies GameConstants;

/** rules.md v0.1 3.3.2 の盤面の生成条件の数値。 */
export const BOARD_GENERATION_CONSTANTS = {
  riverLengthExtra: 4,
  bankMinShareDivisor: 4,
  stationMinPlainNeighbors: 2,
} as const satisfies BoardGenerationConstants;

/** 盤面の一辺の区画数(3.1.1、13章)。 */
export const boardSizeFor = (players: PlayerCount, constants: GameConstants = GAME_CONSTANTS): number =>
  constants.boardSize[players];

/** 史跡の区画数(3.3.2 (f)、13章)。 */
export const monumentCellsFor = (
  players: PlayerCount,
  constants: GameConstants = GAME_CONSTANTS,
): number => constants.monumentCells[players];

/** 毎ラウンドに来る入居者の数(5.3.4、13章)。 */
export const tenantsPerRoundFor = (
  players: PlayerCount,
  constants: GameConstants = GAME_CONSTANTS,
): number => players * constants.tenantsPerRoundPerPlayer;

/** 募集の上限(5.3.3、13章)。 */
export const recruitLimitFor = (
  players: PlayerCount,
  constants: GameConstants = GAME_CONSTANTS,
): number => players * constants.recruitLimitPerPlayer;
