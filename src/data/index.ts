// データ層の公開の入口である。
import { CARDS } from './cards';
import { GAME_CONSTANTS } from './config';
import { CONTRACTS } from './contracts';
import { canonicalJson, fnv1a64 } from './hash';
import { TENANTS } from './tenants';
import type { CardDef, ContractDef, GameConstants, TenantDef } from './types';

export * from './types';
export { CARDS, type CardKey } from './cards';
export { TENANTS, type TenantKey } from './tenants';
export { CONTRACTS, type ContractKey } from './contracts';
export {
  GAME_CONSTANTS,
  boardSizeFor,
  monumentCellsFor,
  recruitLimitFor,
  tenantsPerRoundFor,
} from './config';
export { canonicalJson, fnv1a64 } from './hash';

/** ゲームが使うデータ一式。 */
export type GameData = {
  readonly constants: GameConstants;
  readonly cards: readonly CardDef[];
  readonly tenants: readonly TenantDef[];
  readonly contracts: readonly ContractDef[];
};

export const GAME_DATA: GameData = {
  constants: GAME_CONSTANTS,
  cards: CARDS,
  tenants: TENANTS,
  contracts: CONTRACTS,
};

/** データ一式の版。キーを整列した JSON の FNV-1a(64ビット)から作る。 */
export const dataVersionOf = (data: GameData): string => fnv1a64(canonicalJson(data));

export const DATA_VERSION: string = dataVersionOf(GAME_DATA);
