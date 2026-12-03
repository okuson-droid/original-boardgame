// ゲームの状態の型である。GameState は JSON に直列化できる形に保つ。
import type { GameData, PlayerCount } from '../data';

/** 区画の番号。行 r・列 c(0始まり)の区画は r * size + c。 */
export type Cell = number;

/** 区画の地形(3.2)。 */
export type Terrain = 'plain' | 'river' | 'hill' | 'monument' | 'station';

/** 盤面(3.1〜3.3)。生成した後は変わらない。 */
export type Board = {
  readonly size: number;
  readonly terrain: readonly Terrain[];
  /** 2つの駅の区画。 */
  readonly stations: readonly Cell[];
  /** 川でない区画が属する岸(0 か 1)。川の区画は -1。 */
  readonly bank: readonly number[];
};

/** シード付きの擬似乱数の状態。 */
export type RngState = { s: number };

/** 街に建ったもの。 */
export type Structure =
  | { kind: 'road' | 'bridge'; owner: number; order: number }
  | { kind: 'building'; owner: number; cardId: string; tenants: string[]; order: number };

/** 図面の列の項目(2.2)。 */
export type PlanItem =
  | { id: string; kind: 'road'; cell: Cell }
  | { id: string; kind: 'building'; cardId: string; cell: Cell }
  | { id: string; kind: 'contract'; key: string };

/** 区画を指定する図面の項目(道と建物)。 */
export type SiteItem = Exclude<PlanItem, { kind: 'contract' }>;

/** 設計中の建物(2.3)。 */
export type DraftItem = { id: string; cardId: string; cell: Cell; progress: number };

export type PlayerState = {
  seat: number;
  money: number;
  hand: string[];
  plan: PlanItem[];
  drafts: DraftItem[];
  /** 図面の項目の通し番号の次の値。 */
  nextItemNo: number;
  /** このラウンドに残る行動力。 */
  ap: number;
  declared: boolean;
  designDone: boolean;
  contracts: string[];
  /** このラウンドに資金で行動力を増やしたか(extraActionCost)。 */
  boughtAction?: boolean;
};

/** 設計フェイズ開始時の公開の値(decisions.md I-001)。 */
export type DesignSnapshot = { handCount: number; planCount: number; draftCount: number };

export type Phase = 'design' | 'build' | 'fill' | 'over';

export type PendingKind = 'design' | 'execute' | 'conflict' | 'intake' | 'fill';

export type Pending = { player: number; kind: PendingKind; options: string[] };

/** 着工フェイズの進み具合。 */
export type BuildProgress = {
  /** まだ処理していない、宣言したプレイヤー(処理する順)。 */
  queue: number[];
  /** 処理中のプレイヤー。 */
  current: number | null;
  /** 処理中のプレイヤーの段階。 */
  step: 'plan' | 'intake';
  /** 処理中のプレイヤーの着工を始めた時点の、街に建った順の通し番号(builderIntakeNewOnly で使う)。 */
  startOrder?: number;
};

/** 空きへの入居の進み具合(9.3)。 */
export type FillProgress = {
  /** 入居の順(開始時の受付順)。 */
  order: number[];
  /** order の中の、次に迎える席の位置。 */
  index: number;
  passed: boolean[];
};

/** 出来事。visibleTo が席の番号なら、その席にだけ見せる。 */
export type GameEvent = { visibleTo: 'all' | number } & EventBody;

export type EventBody =
  | { type: 'phase'; round: number; phase: Phase }
  | { type: 'design_road'; seat: number; itemId: string; cell: Cell }
  | { type: 'design_draw'; seat: number; itemId: string; cardId: string; cell: Cell }
  | { type: 'design_work'; seat: number; itemId: string; progress: number }
  | { type: 'design_contract'; seat: number; itemId: string; key: string }
  | { type: 'design_declare'; seat: number }
  | { type: 'design_buy'; seat: number; cost: number }
  | { type: 'design_swap'; seat: number; removed: string; drawn: string }
  | { type: 'design_cancel'; seat: number; itemId: string; cardId: string | null }
  | { type: 'design_done'; seat: number }
  | { type: 'declarations'; seats: number[] }
  | { type: 'build_start'; seat: number }
  | { type: 'exec'; seat: number; itemId: string; what: 'road' | 'bridge' | 'building'; cell: Cell; cardId: string | null; cost: number }
  | { type: 'redesign'; seat: number; itemId: string; what: 'road' | 'bridge' | 'building'; from: Cell; cell: Cell; cardId: string | null; cost: number }
  | { type: 'evict'; seat: number; victim: number; cell: Cell; cardId: string; fee: number; tenants: string[] }
  | { type: 'withdraw'; seat: number; itemId: string; auto: boolean; causes: ConflictCause[] }
  | { type: 'contract_gained'; seat: number; itemId: string; key: string }
  | { type: 'card_drawn'; seat: number; cardId: string }
  | { type: 'cards_drawn'; seat: number; count: number }
  | { type: 'take'; seat: number; tenantId: string; cell: Cell }
  | { type: 'intake_end'; seat: number; auto: boolean }
  | { type: 'moved_to_back'; seat: number; order: number[] }
  | { type: 'pass'; seat: number; auto: boolean }
  | { type: 'income'; seat: number; base: number; rent: number }
  | { type: 'tenants_arrived'; tenantIds: string[] }
  | { type: 'tenants_departed'; tenantIds: string[] }
  | { type: 'preview'; tenantIds: string[] }
  | { type: 'contract_revealed'; key: string }
  | { type: 'game_over' };

/** 衝突の原因(8.5 の表の行)。 */
export type ConflictCause =
  | 'opponent_building'
  | 'own_building'
  | 'road'
  | 'disconnected'
  | 'placement'
  | 'unaffordable'
  /** 公募を得られない(8.4.2)。 */
  | 'contract';

export type GameConfig = { readonly players: PlayerCount; readonly data?: GameData };

export type ResolvedConfig = { readonly players: PlayerCount; readonly data: GameData };

export type GameState = {
  config: ResolvedConfig;
  seed: number;
  rng: RngState;
  board: Board;
  round: number;
  phase: Phase;
  players: PlayerState[];
  /** 受付順(10章)。席の番号の列。 */
  order: number[];
  city: (Structure | null)[];
  /** 街に建った順の通し番号の次の値。 */
  nextOrder: number;
  /** 街に建った順の履歴(12.1)。 */
  history: { order: number; cell: Cell; owner: number; what: 'road' | 'bridge' | 'building'; cardId: string | null }[];
  cardDeck: string[];
  tenantDeck: string[];
  /** 予告(4.5)。 */
  preview: string[];
  /** 募集。先頭ほど古い(5.3.3、R-019)。 */
  recruit: string[];
  /** 募集の上限を超えて去った入居者。 */
  departed: string[];
  /** 伏せてある公募(先頭から公開する)。 */
  contractDeck: string[];
  /** 公開された公募。 */
  openContracts: string[];
  /** 公募を得た席。キーは公募のキー。 */
  contractOwners: Record<string, number>;
  designOrder: number[];
  designIndex: number;
  designSnapshot: DesignSnapshot[];
  /** 設計フェイズ開始時の山札の枚数(設計フェイズの間、他の席にはこの値を見せる。手札の入れ替え)。 */
  designDeckCount?: number;
  /** 手札の入れ替えで除いたカード(伏せたまま。誰にも見せない)。 */
  discard?: string[];
  build: BuildProgress | null;
  fill: FillProgress | null;
  pending: Pending | null;
  /** 直前の applyMove で起きた出来事。 */
  events: GameEvent[];
};

/** 選択肢。 */
export type Option = { readonly id: string; readonly kind: PendingKind; readonly player: number };

/** 得点の内訳(11章)。 */
export type ScoreBreakdown = {
  seat: number;
  buildings: number;
  houseBonus: number;
  roads: number;
  contracts: number;
  money: number;
  total: number;
  /** 1始まりの順位(11.7)。 */
  rank: number;
};
