// 対局の進行である。applyMove は引数の state を変更せず、新しい state を返す。
import { CARDS, CONTRACTS, GAME_CONSTANTS, BOARD_GENERATION_CONSTANTS, TENANTS, type GameData } from '../data';
import { generateBoard } from './board';
import { cellName, parseCell } from './cells';
import { createRng, shuffle } from './rng';
import {
  analyzeAction,
  buildingFailure,
  canGainContract,
  cityModel,
  cardDefOf,
  computeOverlay,
  conflictMeans,
  evictionFee,
  intakePairsFor,
  itemCost,
  roadFailure,
  roadKindAt,
  tenantDefOf,
} from './rules';
import type {
  Cell,
  ConflictCause,
  EventBody,
  GameConfig,
  GameState,
  Option,
  Pending,
  PlanItem,
  PlayerState,
  ResolvedConfig,
  SiteItem,
} from './types';

export const DEFAULT_DATA: GameData = {
  constants: GAME_CONSTANTS,
  boardGeneration: BOARD_GENERATION_CONSTANTS,
  cards: CARDS,
  tenants: TENANTS,
  contracts: CONTRACTS,
};

/** 席の英字(図面の項目のIDに使う)。 */
export const seatLetter = (seat: number): string => 'abcdefgh'[seat] ?? `s${seat}`;

const playerOf = (state: GameState, seat: number): PlayerState => {
  const player = state.players[seat];
  if (player === undefined) throw new Error(`席がない: ${seat}`);
  return player;
};

const emit = (state: GameState, body: EventBody, visibleTo: 'all' | number = 'all'): void => {
  state.events.push({ visibleTo, ...body });
};

/** 種類ごとに個体IDを作る(例: nagaya#1〜nagaya#12)。データの順に並ぶ。 */
const instances = (defs: readonly { key: string; copies: number }[]): string[] =>
  defs.flatMap((d) => Array.from({ length: d.copies }, (_, i) => `${d.key}#${i + 1}`));

const tenantsPerRound = (state: GameState): number =>
  state.config.players * state.config.data.constants.tenantsPerRoundPerPlayer;

/** 入居者の山から n 人を引く。足りなければある分だけ(5.3.4)。 */
const drawTenants = (state: GameState, n: number): string[] => state.tenantDeck.splice(0, n);

/** 山札から n 枚を手札に引く。尽きていたら引かない(8.3.3)。 */
const drawCards = (state: GameState, seat: number, n: number): void => {
  const drawn = state.cardDeck.splice(0, n);
  const player = playerOf(state, seat);
  for (const cardId of drawn) {
    player.hand.push(cardId);
    emit(state, { type: 'card_drawn', seat, cardId }, seat);
  }
  emit(state, { type: 'cards_drawn', seat, count: drawn.length });
};

// ---------------------------------------------------------------- 準備(4章)

export const resolveConfig = (config: GameConfig): ResolvedConfig => ({
  players: config.players,
  data: config.data ?? DEFAULT_DATA,
});

export const createGame = (config: GameConfig, seed: number): GameState => {
  const resolved = resolveConfig(config);
  const { players, data } = resolved;
  const { constants } = data;
  if (players < constants.playerCount.min || players > constants.playerCount.max) {
    throw new Error(`人数が範囲外である: ${players}`);
  }
  if (constants.previewRounds !== 1) {
    throw new Error('予告が見えるラウンド数は 1 だけを実装している');
  }
  if (!Number.isInteger(seed)) throw new Error(`シードは整数である: ${seed}`);
  const rng = createRng(seed);
  // 乱数の消費順: 盤面 → 受付順 → 公募 → 入居者の山 → 建物カードの山札。
  const board = generateBoard(players, rng, constants, data.boardGeneration);
  const order = shuffle(rng, Array.from({ length: players }, (_, i) => i));
  const contractDeck = shuffle(
    rng,
    data.contracts.map((c) => c.key),
  ).slice(0, constants.contractsPerGame);
  const openContracts = contractDeck.splice(0, constants.contractsOpenAtStart);
  const tenantDeck = shuffle(rng, instances(data.tenants));
  const cardDeck = shuffle(rng, instances(data.cards));

  const state: GameState = {
    config: resolved,
    seed,
    rng,
    board,
    round: 1,
    phase: 'design',
    players: Array.from({ length: players }, (_, seat) => ({
      seat,
      money: constants.startingMoney,
      hand: [],
      plan: [],
      drafts: [],
      nextItemNo: 1,
      ap: 0,
      declared: false,
      designDone: false,
      contracts: [],
    })),
    order,
    city: board.terrain.map(() => null),
    nextOrder: 1,
    history: [],
    cardDeck,
    tenantDeck,
    preview: [],
    recruit: [],
    departed: [],
    contractDeck,
    openContracts,
    contractOwners: {},
    designOrder: [],
    designIndex: 0,
    designSnapshot: [],
    build: null,
    fill: null,
    pending: null,
    events: [],
  };
  // 4.5: 人数ぶんを募集に、人数ぶんを予告に公開する。
  state.recruit = drawTenants(state, tenantsPerRound(state));
  state.preview = drawTenants(state, tenantsPerRound(state));
  // 4.6: 席の順に、各プレイヤーが最初の手札を引く。
  for (const player of state.players) {
    player.hand = state.cardDeck.splice(0, constants.startingHandSize);
  }
  startDesign(state);
  advance(state);
  return state;
};

// ---------------------------------------------------------------- フェイズの開始と終了

const startDesign = (state: GameState): void => {
  const { actionPointsPerRound } = state.config.data.constants;
  state.phase = 'design';
  for (const player of state.players) {
    player.ap = actionPointsPerRound;
    player.declared = false;
    player.designDone = false;
    if (player.boughtAction !== undefined) player.boughtAction = false;
  }
  state.designOrder = [...state.order];
  state.designIndex = 0;
  state.designSnapshot = state.players.map((p) => ({
    handCount: p.hand.length,
    planCount: p.plan.length,
    draftCount: p.drafts.length,
  }));
  if (state.config.data.constants.swapActionCost > 0) state.designDeckCount = state.cardDeck.length;
  state.build = null;
  state.fill = null;
  emit(state, { type: 'phase', round: state.round, phase: 'design' });
};

const startBuild = (state: GameState): void => {
  state.phase = 'build';
  const declared = state.order.filter((seat) => playerOf(state, seat).declared);
  state.build = { queue: [...declared], current: null, step: 'plan' };
  emit(state, { type: 'phase', round: state.round, phase: 'build' });
  // 出来事には複製を入れる。queue はこの後の処理で先頭から取り除かれる。
  emit(state, { type: 'declarations', seats: [...declared] });
};

const startFill = (state: GameState): void => {
  state.phase = 'fill';
  state.build = null;
  state.fill = { order: [...state.order], index: 0, passed: state.players.map(() => false) };
  emit(state, { type: 'phase', round: state.round, phase: 'fill' });
};

/** 着工フェイズの終わり。第8ラウンドなら終局、それ以外は収入フェイズを行う(5.0、5.3)。 */
const endConstruction = (state: GameState): void => {
  const { constants } = state.config.data;
  state.fill = null;
  if (state.round >= constants.rounds) {
    state.phase = 'over';
    emit(state, { type: 'phase', round: state.round, phase: 'over' });
    emit(state, { type: 'game_over' });
    return;
  }
  // 受付順の先頭を最後尾へ移す(rotateOrderEachRound)。
  if (constants.rotateOrderEachRound) {
    const [head, ...rest] = state.order;
    if (head !== undefined) {
      state.order = [...rest, head];
      emit(state, { type: 'moved_to_back', seat: head, order: [...state.order] });
    }
  }
  // 5.3.1 収入。
  for (const player of state.players) {
    let rent = 0;
    for (const s of state.city) {
      if (s?.kind === 'building' && s.owner === player.seat) {
        for (const tenantId of s.tenants) rent += tenantDefOf(state, tenantId).rent;
      }
    }
    player.money += constants.baseIncome + rent;
    emit(state, { type: 'income', seat: player.seat, base: constants.baseIncome, rent });
  }
  // 5.3.2 予告を募集へ移す。
  const arrived = state.preview;
  state.recruit.push(...arrived);
  state.preview = [];
  emit(state, { type: 'tenants_arrived', tenantIds: [...arrived] });
  // 5.3.3 上限を超えた分を、古い順に取り除く。
  const limit = state.config.players * constants.recruitLimitPerPlayer;
  const excess = Math.max(0, state.recruit.length - limit);
  const departed = state.recruit.splice(0, excess);
  state.departed.push(...departed);
  if (departed.length > 0) emit(state, { type: 'tenants_departed', tenantIds: [...departed] });
  // 5.3.4 新しい予告。
  state.preview = drawTenants(state, tenantsPerRound(state));
  emit(state, { type: 'preview', tenantIds: [...state.preview] });
  // 5.3.5 公募の公開。
  const { min, max } = constants.contractRevealRounds;
  if (state.round >= min && state.round <= max) {
    for (const key of state.contractDeck.splice(0, constants.contractsRevealedPerRound)) {
      state.openContracts.push(key);
      emit(state, { type: 'contract_revealed', key });
    }
  }
  state.round += 1;
  startDesign(state);
};

/** 着工したプレイヤーの処理を終え、受付順の最後尾へ移す(10.3)。 */
const finishBuilder = (state: GameState, seat: number): void => {
  state.order = [...state.order.filter((s) => s !== seat), seat];
  emit(state, { type: 'moved_to_back', seat, order: [...state.order] });
  if (state.build !== null) state.build.current = null;
};

// ---------------------------------------------------------------- 選択肢

const designOptions = (state: GameState, seat: number): string[] => {
  const player = playerOf(state, seat);
  const options: string[] = [];
  const size = state.board.size;
  if (player.ap >= 1) {
    const { model } = computeOverlay(state, seat);
    for (let cell = 0; cell < model.length; cell += 1) {
      if (roadFailure(state, model, cell) === null) options.push(`road:${cellName(cell, size)}`);
    }
    for (const cardId of player.hand) {
      for (let cell = 0; cell < model.length; cell += 1) {
        if (buildingFailure(state, model, cardId, cell) === null) {
          options.push(`draw:${cardId}:${cellName(cell, size)}`);
        }
      }
    }
    for (const draft of player.drafts) options.push(`work:${draft.id}`);
    // 6.4: 公開されていて、まだ誰も得ておらず、図面にまだ描いておらず、重ね図で条件を満たす公募。
    for (const key of state.openContracts) {
      if (player.plan.some((p) => p.kind === 'contract' && p.key === key)) continue;
      if (canGainContract(state, model, seat, key)) options.push(`contract:${key}`);
    }
    if (!player.declared && player.ap >= state.config.data.constants.declareActionCost) options.push('declare');
  }
  const buyCost = state.config.data.constants.extraActionCost;
  if (buyCost > 0 && player.boughtAction !== true && player.money >= buyCost) options.push('buy');
  // 6.8: 手札を入れ替える(山札が残っているときだけ)。
  const swapCost = state.config.data.constants.swapActionCost;
  if (swapCost > 0 && player.ap >= swapCost && state.cardDeck.length > 0) {
    for (const cardId of player.hand) options.push(`swap:${cardId}`);
  }
  for (const item of player.plan) options.push(`cancel:${item.id}`);
  for (const draft of player.drafts) options.push(`cancel:${draft.id}`);
  options.push('done');
  return options;
};

const takeOptions = (state: GameState, seat: number): string[] =>
  intakePairsFor(state, seat).map((p) => `take:${p.tenantId}:${cellName(p.cell, state.board.size)}`);

/**
 * 次の選択待ちを立てる。選べる手段が1つしかない場面は自動で進める(decisions.md I-003)。
 */
export const advance = (state: GameState): void => {
  for (;;) {
    if (state.phase === 'over') {
      state.pending = null;
      return;
    }
    if (state.phase === 'design') {
      const seat = state.designOrder[state.designIndex];
      if (seat === undefined) {
        startBuild(state);
        continue;
      }
      state.pending = { player: seat, kind: 'design', options: designOptions(state, seat) };
      return;
    }
    if (state.phase === 'build') {
      const build = state.build;
      if (build === null) throw new Error('着工フェイズの進み具合がない');
      if (build.current === null) {
        const next = build.queue.shift();
        if (next === undefined) {
          startFill(state);
          continue;
        }
        build.current = next;
        build.step = 'plan';
        build.startOrder = state.nextOrder;
        emit(state, { type: 'build_start', seat: next });
      }
      const seat = build.current;
      const player = playerOf(state, seat);
      if (build.step === 'plan') {
        const item = player.plan[0];
        if (item === undefined) {
          build.step = 'intake';
          continue;
        }
        if (item.kind === 'contract') {
          // 8.4: 選べる手段が1つしかないので、選択待ちを立てずに解決する(I-003)。
          if (canGainContract(state, cityModel(state), seat, item.key)) gainContract(state, seat, item.key, item.id);
          else withdrawItem(state, seat, true, ['contract']);
          continue;
        }
        const analysis = analyzeAction(state, seat, item);
        if (analysis.causes.length === 0) {
          state.pending = { player: seat, kind: 'execute', options: ['exec', 'withdraw'] };
          return;
        }
        const means = conflictMeans(state, seat, item, analysis);
        if (means.redesign.length === 0 && !means.evict) {
          withdrawItem(state, seat, true, analysis.causes);
          continue;
        }
        const options = ['withdraw', ...means.redesign.map((c) => `redesign:${cellName(c, state.board.size)}`)];
        if (means.evict) options.push('evict');
        state.pending = { player: seat, kind: 'conflict', options };
        return;
      }
      // builderIntakeNewOnly: 着工したプレイヤーの入居は、この着工で建てた建物だけ(残りの空きは空きへの入居で)。
      const startOrder = build.startOrder ?? 0;
      const takes = takeOptions(state, seat).filter((id) => {
        if (!state.config.data.constants.builderIntakeNewOnly) return true;
        const cell = parseCell(id.split(':')[2] ?? '', state.board.size);
        const s = cell === null ? null : state.city[cell];
        return s?.kind === 'building' && s.order >= startOrder;
      });
      if (takes.length === 0) {
        emit(state, { type: 'intake_end', seat, auto: true });
        finishBuilder(state, seat);
        continue;
      }
      state.pending = { player: seat, kind: 'intake', options: [...takes, 'stop'] };
      return;
    }
    // 空きへの入居(9.3)。
    const fill = state.fill;
    if (fill === null) throw new Error('空きへの入居の進み具合がない');
    if (fill.passed.every((p) => p)) {
      endConstruction(state);
      continue;
    }
    const seat = fill.order[fill.index] as number;
    if (fill.passed[seat] === true) {
      fill.index = (fill.index + 1) % fill.order.length;
      continue;
    }
    const takes = takeOptions(state, seat);
    if (takes.length === 0) {
      fill.passed[seat] = true;
      emit(state, { type: 'pass', seat, auto: true });
      fill.index = (fill.index + 1) % fill.order.length;
      continue;
    }
    state.pending = { player: seat, kind: 'fill', options: [...takes, 'pass'] };
    return;
  }
};

// ---------------------------------------------------------------- 着工の処理

/** 項目を区画 cell で実行し、費用と追加の費用を払い、街に置く(8.3.2、8.3.3)。 */
const placeItem = (state: GameState, seat: number, item: SiteItem, cell: Cell, extra: number): number => {
  const player = playerOf(state, seat);
  const cost = itemCost(state, item, cell);
  player.money -= cost + extra;
  if (player.money < 0) throw new Error('資金が負になった');
  const order = state.nextOrder;
  state.nextOrder += 1;
  if (item.kind === 'road') {
    const kind = roadKindAt(state, cell);
    state.city[cell] = { kind, owner: seat, order };
    state.history.push({ order, cell, owner: seat, what: kind, cardId: null });
  } else {
    state.city[cell] = { kind: 'building', owner: seat, cardId: item.cardId, tenants: [], order };
    state.history.push({ order, cell, owner: seat, what: 'building', cardId: item.cardId });
  }
  return cost;
};

const drawAfterBuilding = (state: GameState, seat: number, item: SiteItem): void => {
  if (item.kind === 'building') drawCards(state, seat, state.config.data.constants.drawPerBuilding);
};

const whatOf = (state: GameState, item: SiteItem, cell: Cell): 'road' | 'bridge' | 'building' =>
  item.kind === 'road' ? roadKindAt(state, cell) : 'building';

const currentItem = (state: GameState, seat: number): PlanItem => {
  const item = playerOf(state, seat).plan[0];
  if (item === undefined) throw new Error('処理中の図面の項目がない');
  return item;
};

/** 処理中の、区画を指定する項目(道か建物)。 */
const currentSiteItem = (state: GameState, seat: number): SiteItem => {
  const item = currentItem(state, seat);
  if (item.kind === 'contract') throw new Error('処理中の項目が公募である');
  return item;
};

/** 公募を得る(8.4.1)。 */
const gainContract = (state: GameState, seat: number, key: string, itemId: string): void => {
  const player = playerOf(state, seat);
  player.plan.shift();
  player.contracts.push(key);
  state.contractOwners[key] = seat;
  emit(state, { type: 'contract_gained', seat, itemId, key });
};

/** 撤回(8.8)。費用を払わず、建物ならカードを手札に戻す。 */
const withdrawItem = (state: GameState, seat: number, auto: boolean, causes: ConflictCause[]): void => {
  const player = playerOf(state, seat);
  const item = currentItem(state, seat);
  player.plan.shift();
  if (item.kind === 'building') player.hand.push(item.cardId);
  emit(state, { type: 'withdraw', seat, itemId: item.id, auto, causes });
};

const execItem = (state: GameState, seat: number): void => {
  const player = playerOf(state, seat);
  const item = currentSiteItem(state, seat);
  const cost = placeItem(state, seat, item, item.cell, 0);
  player.plan.shift();
  emit(state, {
    type: 'exec',
    seat,
    itemId: item.id,
    what: whatOf(state, item, item.cell),
    cell: item.cell,
    cardId: item.kind === 'building' ? item.cardId : null,
    cost,
  });
  drawAfterBuilding(state, seat, item);
};

const redesignItem = (state: GameState, seat: number, cell: Cell): void => {
  const player = playerOf(state, seat);
  const item = currentSiteItem(state, seat);
  const surcharge = state.config.data.constants.redesignSurcharge;
  const cost = placeItem(state, seat, item, cell, surcharge);
  player.plan.shift();
  emit(state, {
    type: 'redesign',
    seat,
    itemId: item.id,
    what: whatOf(state, item, cell),
    from: item.cell,
    cell,
    cardId: item.kind === 'building' ? item.cardId : null,
    cost: cost + surcharge,
  });
  drawAfterBuilding(state, seat, item);
};

/** 立ち退き(8.7)。 */
const evictAndExec = (state: GameState, seat: number): void => {
  const player = playerOf(state, seat);
  const item = currentSiteItem(state, seat);
  const occupant = state.city[item.cell];
  if (occupant?.kind !== 'building' || occupant.owner === seat) throw new Error('立ち退きの対象がない');
  const victim = playerOf(state, occupant.owner);
  const fee = evictionFee(state, occupant.cardId);
  player.money -= fee;
  victim.money += fee;
  victim.hand.push(occupant.cardId);
  // R-019: 同時に戻る入居者は、その建物に入った順に募集の末尾へ入る。
  state.recruit.push(...occupant.tenants);
  state.city[item.cell] = null;
  emit(state, {
    type: 'evict',
    seat,
    victim: victim.seat,
    cell: item.cell,
    cardId: occupant.cardId,
    fee,
    tenants: [...occupant.tenants],
  });
  execItem(state, seat);
};

const takeTenant = (state: GameState, seat: number, tenantId: string, cell: Cell): void => {
  const index = state.recruit.indexOf(tenantId);
  const s = state.city[cell];
  if (index < 0 || s?.kind !== 'building') throw new Error('入居の組が不正である');
  state.recruit.splice(index, 1);
  s.tenants.push(tenantId);
  emit(state, { type: 'take', seat, tenantId, cell });
};

// ---------------------------------------------------------------- 設計の処理

const newItemId = (player: PlayerState): string => {
  const id = `${seatLetter(player.seat)}${player.nextItemNo}`;
  player.nextItemNo += 1;
  return id;
};

const applyDesign = (state: GameState, seat: number, optionId: string): void => {
  const player = playerOf(state, seat);
  const size = state.board.size;
  const [verb, ...args] = optionId.split(':');
  const cellArg = (name: string | undefined): Cell => {
    const cell = parseCell(name ?? '', size);
    if (cell === null) throw new Error(`区画が不正である: ${optionId}`);
    return cell;
  };
  switch (verb) {
    case 'road': {
      const cell = cellArg(args[0]);
      const id = newItemId(player);
      player.ap -= 1;
      player.plan.push({ id, kind: 'road', cell });
      emit(state, { type: 'design_road', seat, itemId: id, cell }, seat);
      return;
    }
    case 'draw': {
      const cardId = args[0] ?? '';
      const cell = cellArg(args[1]);
      const index = player.hand.indexOf(cardId);
      if (index < 0) throw new Error(`手札にない: ${cardId}`);
      player.hand.splice(index, 1);
      player.ap -= 1;
      const id = newItemId(player);
      if (cardDefOf(state, cardId).actions <= 1) {
        player.plan.push({ id, kind: 'building', cardId, cell });
      } else {
        player.drafts.push({ id, cardId, cell, progress: 1 });
      }
      emit(state, { type: 'design_draw', seat, itemId: id, cardId, cell }, seat);
      return;
    }
    case 'work': {
      const id = args[0] ?? '';
      const index = player.drafts.findIndex((d) => d.id === id);
      const draft = player.drafts[index];
      if (draft === undefined) throw new Error(`設計中の建物がない: ${id}`);
      player.ap -= 1;
      draft.progress += 1;
      if (draft.progress >= cardDefOf(state, draft.cardId).actions) {
        player.drafts.splice(index, 1);
        player.plan.push({ id: draft.id, kind: 'building', cardId: draft.cardId, cell: draft.cell });
      }
      emit(state, { type: 'design_work', seat, itemId: id, progress: draft.progress }, seat);
      return;
    }
    case 'contract': {
      const key = args[0] ?? '';
      const id = newItemId(player);
      player.ap -= 1;
      player.plan.push({ id, kind: 'contract', key });
      emit(state, { type: 'design_contract', seat, itemId: id, key }, seat);
      return;
    }
    case 'buy': {
      const cost = state.config.data.constants.extraActionCost;
      player.money -= cost;
      player.ap += 1;
      player.boughtAction = true;
      emit(state, { type: 'design_buy', seat, cost });
      return;
    }
    case 'swap': {
      // 6.8: 手札の1枚を伏せたまま捨て札にし、山札の一番上から1枚引く。乱数は使わない。
      const cardId = args[0] ?? '';
      if (!player.hand.includes(cardId)) throw new Error(`手札にない: ${cardId}`);
      const drawn = state.cardDeck.shift();
      if (drawn === undefined) throw new Error('山札がない');
      player.hand = player.hand.filter((c) => c !== cardId);
      player.hand.push(drawn);
      state.discard = [...(state.discard ?? []), cardId];
      player.ap -= state.config.data.constants.swapActionCost;
      emit(state, { type: 'design_swap', seat, removed: cardId, drawn }, seat);
      return;
    }
    case 'declare': {
      player.ap -= state.config.data.constants.declareActionCost;
      player.declared = true;
      emit(state, { type: 'design_declare', seat }, seat);
      return;
    }
    case 'cancel': {
      const id = args[0] ?? '';
      const planIndex = player.plan.findIndex((p) => p.id === id);
      let cardId: string | null = null;
      if (planIndex >= 0) {
        const [item] = player.plan.splice(planIndex, 1);
        if (item?.kind === 'building') cardId = item.cardId;
      } else {
        const draftIndex = player.drafts.findIndex((d) => d.id === id);
        if (draftIndex < 0) throw new Error(`図面の項目がない: ${id}`);
        const [draft] = player.drafts.splice(draftIndex, 1);
        cardId = draft?.cardId ?? null;
      }
      if (cardId !== null) player.hand.push(cardId);
      emit(state, { type: 'design_cancel', seat, itemId: id, cardId }, seat);
      return;
    }
    case 'done': {
      player.designDone = true;
      state.designIndex += 1;
      emit(state, { type: 'design_done', seat });
      return;
    }
    default:
      throw new Error(`設計の選択肢が不正である: ${optionId}`);
  }
};

// ---------------------------------------------------------------- 公開 API

/** applyMove 用の複製。変わらない部分(設定・盤面)は共有する。 */
const cloneForMove = (state: GameState): GameState => {
  const { config, board, pending: _pending, events: _events, ...rest } = state;
  return { ...structuredClone(rest), config, board, pending: null, events: [] };
};

export const getOptions = (state: GameState): Option[] => {
  const pending: Pending | null = state.pending;
  if (pending === null) return [];
  return pending.options.map((id) => ({ id, kind: pending.kind, player: pending.player }));
};

export const isGameOver = (state: GameState): boolean => state.phase === 'over';

export const applyMove = (state: GameState, optionId: string): GameState => {
  const pending = state.pending;
  if (pending === null) throw new Error('選択待ちがない');
  if (!pending.options.includes(optionId)) throw new Error(`合法でない選択肢である: ${optionId}`);
  const next = cloneForMove(state);
  const seat = pending.player;
  const size = next.board.size;
  const [verb, ...args] = optionId.split(':');
  switch (pending.kind) {
    case 'design':
      applyDesign(next, seat, optionId);
      break;
    case 'execute':
      if (verb === 'exec') execItem(next, seat);
      else withdrawItem(next, seat, false, analyzeAction(next, seat, currentSiteItem(next, seat)).causes);
      break;
    case 'conflict': {
      const causes = analyzeAction(next, seat, currentSiteItem(next, seat)).causes;
      if (verb === 'withdraw') withdrawItem(next, seat, false, causes);
      else if (verb === 'evict') evictAndExec(next, seat);
      else redesignItem(next, seat, parseCell(args[0] ?? '', size) as Cell);
      break;
    }
    case 'intake':
      if (verb === 'stop') {
        emit(next, { type: 'intake_end', seat, auto: false });
        finishBuilder(next, seat);
      } else {
        takeTenant(next, seat, args[0] ?? '', parseCell(args[1] ?? '', size) as Cell);
      }
      break;
    case 'fill': {
      const fill = next.fill;
      if (fill === null) throw new Error('空きへの入居の進み具合がない');
      if (verb === 'pass') {
        fill.passed[seat] = true;
        emit(next, { type: 'pass', seat, auto: false });
      } else {
        takeTenant(next, seat, args[0] ?? '', parseCell(args[1] ?? '', size) as Cell);
      }
      fill.index = (fill.index + 1) % fill.order.length;
      break;
    }
  }
  advance(next);
  return next;
};
