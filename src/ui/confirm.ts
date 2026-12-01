// 選ぶ前の確認(取り消せない手、取り返しのつかない損、機会を逃す手)である。判定は src/game に任せる。
import { applyMove, isCheckpoint, labelOf, optionPitfalls, type GameState } from '../game';

export type Caution = {
  /** 選んだ後に取り消せない手か。 */
  readonly irreversible: boolean;
  /** 確認に出す文(遊ぶ人に見せる文なので、です・ます調)。空なら確認しない。 */
  readonly messages: readonly string[];
};

const NONE: Caution = { irreversible: false, messages: [] };

/** 終える手(パス・手番の終わり)と、そのときに残っていれば名前を添える手。 */
const FINISHING: Readonly<Record<string, (id: string) => boolean>> = {
  done: (id) => id === 'declare' || id === 'buy' || id.startsWith('contract:'),
  stop: (id) => id.startsWith('take:'),
  pass: (id) => id.startsWith('take:'),
};

/** その手を選ぶ前の確認。自動で答える手には使わない。 */
export const cautionFor = (state: GameState, option: string): Caution => {
  const pending = state.pending;
  if (pending === null || !pending.options.includes(option)) return NONE;
  const messages: string[] = [];
  const after = applyMove(state, option);
  const drew = after.events.some((e) => e.type === 'card_drawn' || e.type === 'cards_drawn');
  const irreversible = isCheckpoint(state, after) || drew;
  if (irreversible) {
    const why = drew ? 'カードを引くため' : after.pending?.player !== pending.player ? '次の人に番が移るため' : '新しい情報が公開されるため';
    messages.push(`この手は、選んだ後に取り消せません(${why})。`);
  }
  for (const p of optionPitfalls(state, pending.player, option)) messages.push(`注意: ${p.message}`);
  const missed = FINISHING[option];
  if (missed !== undefined) {
    const names = pending.options.filter(missed).map((id) => `「${labelOf(state, id)}」`);
    if (names.length > 0) messages.push(`まだ選べる手があります: ${names.join('、')}`);
  }
  return { irreversible, messages };
};
