// 立地条件と入居者の好みの判定の入口である(3.5.5、3.6.4)。
// 第2段階では「条件なし」だけを実装する。それ以外の種類は第3段階で実装する。
import type { PlacementRequirement, Preference } from '../data';
import type { Occupancy } from './rules';
import type { Cell, GameState } from './types';

/** 条件を判定する場面。model は判定に使う街(重ね図か、その時点の街)。 */
export type SiteContext = {
  readonly state: GameState;
  readonly model: readonly Occupancy[];
  readonly cell: Cell;
};

export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`未実装である: ${what}(第3段階で実装する)`);
    this.name = 'NotImplementedError';
  }
}

/** 立地条件を満たすか。 */
export const meetsPlacement = (requirement: PlacementRequirement, _ctx: SiteContext): boolean => {
  if (requirement.kind === 'none') return true;
  throw new NotImplementedError(`立地条件「${requirement.text}」`);
};

/** 入居者の好みを満たすか。cell は入居者が入る建物の区画である。 */
export const meetsPreference = (preference: Preference, _ctx: SiteContext): boolean => {
  if (preference.kind === 'none') return true;
  throw new NotImplementedError(`入居者の好み「${preference.text}」`);
};
