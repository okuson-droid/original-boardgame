// 単体テスト用の補助である。手で組んだ盤面と街で状態を作る。
import { computeBanks } from '../../src/game/board';
import { cellName, parseCell } from '../../src/game/cells';
import { advance, applyMove, createGame } from '../../src/game/engine';
import type { GameData } from '../../src/data';
import type { Board, Cell, GameState, PlanItem, Terrain } from '../../src/game/types';
import { FIXTURE_DATA } from '../fixtures/data';

const TERRAIN: Readonly<Record<string, Terrain>> = {
  '.': 'plain',
  '~': 'river',
  '^': 'hill',
  M: 'monument',
  S: 'station',
};

/** 文字の盤面から Board を作る。. 平地、~ 川、^ 丘、M 史跡、S 駅。 */
export const boardFromRows = (rows: readonly string[]): Board => {
  const size = rows.length;
  const terrain = rows.flatMap((row) => row.split(' ').map((ch) => TERRAIN[ch] ?? 'plain'));
  if (terrain.length !== size * size) throw new Error('盤面が正方形でない');
  const stations = terrain.flatMap((t, i) => (t === 'station' ? [i] : []));
  return { size, terrain, stations, bank: computeBanks(terrain, size).bank };
};

/**
 * 標準の試験盤面(5×5)。
 *   1 2 3 4 5
 * a S . . . .
 * b . . ^ . .
 * c ~ ~ ~ ~ ~
 * d . . . . .
 * e . M . . S
 */
export const TEST_ROWS = ['S . . . .', '. . ^ . .', '~ ~ ~ ~ ~', '. . . . .', '. M . . S'];

/** 手で組んだ盤面で、第1ラウンドの設計フェイズの状態を作る。受付順は席の順、手札は空、資金は既定。 */
export const setupGame = (
  options: { players?: 3 | 4; rows?: readonly string[]; seed?: number; data?: GameData } = {},
): GameState => {
  const state = createGame({ players: options.players ?? 3, data: options.data ?? FIXTURE_DATA }, options.seed ?? 1);
  const board = boardFromRows(options.rows ?? TEST_ROWS);
  state.board = board;
  state.city = board.terrain.map(() => null);
  state.order = state.players.map((p) => p.seat);
  state.designOrder = [...state.order];
  state.designIndex = 0;
  for (const p of state.players) {
    state.cardDeck.push(...p.hand);
    p.hand = [];
  }
  state.designSnapshot = state.players.map(() => ({ handCount: 0, planCount: 0, draftCount: 0 }));
  return refresh(state);
};

/** 手で状態を変えた後に、選択待ちを立て直す。 */
export const refresh = (state: GameState): GameState => {
  state.events = [];
  advance(state);
  return state;
};

export const at = (state: GameState, name: string): Cell => {
  const cell = parseCell(name, state.board.size);
  if (cell === null) throw new Error(`区画が不正: ${name}`);
  return cell;
};

export const nameOf = (state: GameState, cell: Cell): string => cellName(cell, state.board.size);

/** 山札からカードを取り出して手札に入れる。 */
export const giveCard = (state: GameState, seat: number, cardId: string): void => {
  const index = state.cardDeck.indexOf(cardId);
  if (index < 0) throw new Error(`山札にない: ${cardId}`);
  state.cardDeck.splice(index, 1);
  state.players[seat]?.hand.push(cardId);
};

export const putRoad = (state: GameState, name: string, owner: number): void => {
  const cell = at(state, name);
  state.city[cell] = { kind: state.board.terrain[cell] === 'river' ? 'bridge' : 'road', owner, order: state.nextOrder++ };
};

/** 山札からカードを取り出して街に建てる。tenants は入居者の山から取り出す。 */
export const putBuilding = (state: GameState, name: string, owner: number, cardId: string, tenants: string[] = []): void => {
  const index = state.cardDeck.indexOf(cardId);
  if (index < 0) throw new Error(`山札にない: ${cardId}`);
  state.cardDeck.splice(index, 1);
  for (const t of tenants) {
    for (const pile of [state.tenantDeck, state.recruit, state.preview]) {
      const i = pile.indexOf(t);
      if (i >= 0) pile.splice(i, 1);
    }
  }
  state.city[at(state, name)] = { kind: 'building', owner, cardId, tenants: [...tenants], order: state.nextOrder++ };
};

/** 図面の列に項目を直接置く。建物なら山札からカードを取り出す。 */
export const putPlan = (state: GameState, seat: number, item: { kind: 'road'; cell: string } | { kind: 'building'; cardId: string; cell: string }): string => {
  const player = state.players[seat];
  if (player === undefined) throw new Error('席がない');
  const id = `${'abcd'[seat]}${player.nextItemNo++}`;
  let planItem: PlanItem;
  if (item.kind === 'road') {
    planItem = { id, kind: 'road', cell: at(state, item.cell) };
  } else {
    const index = state.cardDeck.indexOf(item.cardId);
    if (index < 0) throw new Error(`山札にない: ${item.cardId}`);
    state.cardDeck.splice(index, 1);
    planItem = { id, kind: 'building', cardId: item.cardId, cell: at(state, item.cell) };
  }
  player.plan.push(planItem);
  return id;
};

export const move = (state: GameState, ...ids: string[]): GameState => ids.reduce((s, id) => applyMove(s, id), state);

/** 設計フェイズの残りの席を、すべて done で終える。 */
export const finishDesign = (state: GameState): GameState => {
  let s = state;
  const round = s.round;
  while (s.phase === 'design' && s.round === round) s = applyMove(s, 'done');
  return s;
};

/** 席 seat に着工を宣言させ(行動力は使わない)、選択待ちを立て直す。 */
export const declare = (state: GameState, ...seats: number[]): GameState => {
  for (const seat of seats) {
    const p = state.players[seat];
    if (p !== undefined) p.declared = true;
  }
  return refresh(state);
};

/** 直前の手で起きた、指定の種類の出来事。 */
export const eventsOf = <T extends GameState['events'][number]['type']>(
  state: GameState,
  type: T,
): Extract<GameState['events'][number], { type: T }>[] =>
  state.events.filter((e): e is Extract<GameState['events'][number], { type: T }> => e.type === type);

export const optionsOf = (state: GameState): string[] => state.pending?.options ?? [];

/** 入居者を山・予告・募集から取り出し、募集をこの並びにする(先頭ほど古い)。 */
export const setRecruit = (state: GameState, ids: string[]): void => {
  state.tenantDeck.push(...state.recruit, ...state.preview);
  state.recruit = [];
  state.preview = [];
  for (const id of ids) {
    const i = state.tenantDeck.indexOf(id);
    if (i < 0) throw new Error(`入居者の山にない: ${id}`);
    state.tenantDeck.splice(i, 1);
  }
  state.recruit = [...ids];
};

/**
 * 第3段階の試験盤面(7×7)。
 *   1 2 3 4 5 6 7
 * a S . . . . . .
 * b . . . . . . .
 * c . . ^ ^ ^ . .
 * d ~ ~ ~ ~ ~ ~ ~
 * e . M . . . . .
 * f . . . . . . .
 * g . . . . . . S
 */
export const WIDE_ROWS = [
  'S . . . . . .',
  '. . . . . . .',
  '. . ^ ^ ^ . .',
  '~ ~ ~ ~ ~ ~ ~',
  '. M . . . . .',
  '. . . . . . .',
  '. . . . . . S',
];

/** 山から種類 key の個体を1つ取り出す(先頭の番号から)。 */
const takeInstance = (piles: string[][], key: string): string => {
  for (const pile of piles) {
    const index = pile.findIndex((id) => id.startsWith(`${key}#`));
    if (index >= 0) return pile.splice(index, 1)[0] as string;
  }
  throw new Error(`残っていない: ${key}`);
};

/** 種類のキーで建物を街に建てる。入居者も種類のキーで指定する。建てたカードの個体IDを返す。 */
export const place = (state: GameState, key: string, name: string, owner = 0, tenantKeys: string[] = []): string => {
  const cardId = takeInstance([state.cardDeck], key);
  const tenants = tenantKeys.map((t) => takeInstance([state.tenantDeck, state.recruit, state.preview], t));
  state.city[at(state, name)] = { kind: 'building', owner, cardId, tenants, order: state.nextOrder++ };
  return cardId;
};

/** 入居者の個体を種類のキーで募集に入れる。個体IDを返す。 */
export const recruitOf = (state: GameState, ...keys: string[]): string[] => {
  setRecruit(state, []);
  const ids = keys.map((k) => takeInstance([state.tenantDeck], k));
  state.recruit = ids;
  return ids;
};

/** 山札から種類 key のカードを1枚手札に入れる。 */
export const giveKey = (state: GameState, seat: number, key: string): string => {
  const cardId = takeInstance([state.cardDeck], key);
  state.players[seat]?.hand.push(cardId);
  return cardId;
};
