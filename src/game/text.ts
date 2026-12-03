// 画面と対話プレイが使う、名前と出来事の文の組み立てである。表示専用で、判定には使わない。
import type { CardDef, Category, ContractDef, GameData, TenantDef, TenantType, Trait } from '../data';
import type { GameEvent } from './types';
import { cellName } from './cells';

export const CATEGORY_NAME: Readonly<Record<Category, string>> = { house: '住宅', shop: '店', factory: '工場', public: '公共' };
export const CATEGORY_LETTER: Readonly<Record<Category, string>> = { house: 'H', shop: 'S', factory: 'F', public: 'P' };
export const TRAIT_NAME: Readonly<Record<Trait, string>> = { green: '緑', pollution: '公害', view: '眺望', attraction: '集客', large: '大型' };
export const TENANT_TYPE_NAME: Readonly<Record<TenantType, string>> = { resident: '住民', shopkeeper: '商店主', business: '事業者' };
export const PHASE_NAME = { design: '設計フェイズ', build: '着工フェイズ', fill: '着工フェイズ(空きへの入居)', over: '終局' } as const;
export const PENDING_NAME = { design: '設計', execute: '着工: 実行', conflict: '着工: 衝突', intake: '着工後の入居', fill: '空きへの入居' } as const;

export const seatName = (seat: number): string => `席${seat}`;

const keyOf = (id: string): string => id.split('#')[0] ?? id;

export const cardDef = (data: GameData, cardId: string): CardDef => {
  const def = data.cards.find((c) => c.key === keyOf(cardId));
  if (def === undefined) throw new Error(`カードが見つからない: ${cardId}`);
  return def;
};

export const tenantDef = (data: GameData, tenantId: string): TenantDef => {
  const def = data.tenants.find((t) => t.key === keyOf(tenantId));
  if (def === undefined) throw new Error(`入居者が見つからない: ${tenantId}`);
  return def;
};

export const contractDef = (data: GameData, key: string): ContractDef => {
  const def = data.contracts.find((c) => c.key === key);
  if (def === undefined) throw new Error(`公募が見つからない: ${key}`);
  return def;
};

/** カードの項目を1行にする(3.5.2)。 */
export const cardSummary = (def: CardDef): string => {
  const capacity = def.capacity === null ? 'なし' : `${TENANT_TYPE_NAME[def.capacity.tenantType]}${def.capacity.count}`;
  const traits = def.traits.length === 0 ? 'なし' : def.traits.map((t) => TRAIT_NAME[t]).join('・');
  return `${def.name} ${CATEGORY_NAME[def.category]} 費用${def.cost} 行動${def.actions} 立地:${def.placement.text} 受入:${capacity} 得点${def.points} 特性:${traits}`;
};

/** 入居者の項目を1行にする(3.6.1)。 */
export const tenantSummary = (def: TenantDef): string =>
  `${def.name} ${TENANT_TYPE_NAME[def.tenantType]} 家賃${def.rent} 好み:${def.preference.text}`;

const what = (w: 'road' | 'bridge' | 'building'): string => ({ road: '道', bridge: '橋', building: '建物' })[w];

const CAUSE_NAME = {
  opponent_building: '区画に相手の建物がある',
  own_building: '区画に自分の建物がある',
  road: '区画に道か橋がある',
  disconnected: 'つながりの決まりを満たさない',
  placement: '立地条件を満たさない',
  unaffordable: '費用を払えない',
  contract: '公募を得られない',
} as const;

/** 出来事の文。 */
export const eventText = (data: GameData, size: number, event: GameEvent): string => {
  const c = (cell: number) => cellName(cell, size);
  const card = (id: string | null) => (id === null ? '' : `${cardDef(data, id).name}(${id})`);
  switch (event.type) {
    case 'phase':
      return `── ラウンド${event.round}・${PHASE_NAME[event.phase]}`;
    case 'design_road':
      return `${seatName(event.seat)} は ${c(event.cell)} に道を描いた(${event.itemId})`;
    case 'design_draw':
      return `${seatName(event.seat)} は ${card(event.cardId)}を ${c(event.cell)} に描き始めた(${event.itemId})`;
    case 'design_work':
      return `${seatName(event.seat)} は ${event.itemId} の設計を進めた(進み ${event.progress})`;
    case 'design_contract':
      return `${seatName(event.seat)} は公募「${contractDef(data, event.key).name}」に応じた(${event.itemId})`;
    case 'design_buy':
      return `${seatName(event.seat)} は資金 ${event.cost} で行動力を1増やした`;
    case 'design_swap':
      return `${seatName(event.seat)} は手札の ${card(event.removed)}を除き、${card(event.drawn)}を引いた`;
    case 'design_declare':
      return `${seatName(event.seat)} は着工を宣言した`;
    case 'design_cancel':
      return `${seatName(event.seat)} は ${event.itemId} を取り消した${event.cardId === null ? '' : `(${card(event.cardId)}は手札へ)`}`;
    case 'design_done':
      return `${seatName(event.seat)} は設計を終えた`;
    case 'declarations':
      return event.seats.length === 0 ? '着工の宣言: なし' : `着工の宣言: ${event.seats.map(seatName).join('、')}`;
    case 'build_start':
      return `${seatName(event.seat)} の着工`;
    case 'exec':
      return `${seatName(event.seat)} の ${event.itemId}: ${c(event.cell)} に${event.cardId === null ? what(event.what) : card(event.cardId)}を置いた(費用 ${event.cost})`;
    case 'redesign':
      return `${seatName(event.seat)} の ${event.itemId}: 設計変更で ${c(event.from)} から ${c(event.cell)} へ。${event.cardId === null ? what(event.what) : card(event.cardId)}を置いた(費用 ${event.cost})`;
    case 'evict':
      return `${seatName(event.seat)} は ${c(event.cell)} の ${seatName(event.victim)} の${card(event.cardId)}を立ち退かせた(立ち退き料 ${event.fee}${event.tenants.length > 0 ? `、入居者 ${event.tenants.join('・')} は募集へ` : ''})`;
    case 'withdraw': {
      const causes = event.causes.length > 0 ? `: ${event.causes.map((x) => CAUSE_NAME[x]).join('、')}` : '';
      // 撤回しか選べなかった理由を添える(費用と公募は撤回だけの原因、それ以外は設計変更先も立ち退きもなかった)。
      const why =
        event.auto && !event.causes.includes('unaffordable') && !event.causes.includes('contract')
          ? '(設計変更できる区画がなく、立ち退きも選べなかった)'
          : '';
      return `${event.auto ? '⚠ ' : ''}${seatName(event.seat)} の ${event.itemId} を撤回した${event.auto ? '(自動)' : ''}${causes}${why}`;
    }
    case 'contract_gained':
      return `${seatName(event.seat)} は公募「${contractDef(data, event.key).name}」を得た`;
    case 'card_drawn':
      return `${seatName(event.seat)} は ${card(event.cardId)}を引いた`;
    case 'cards_drawn':
      return `${seatName(event.seat)} は山札から ${event.count} 枚引いた`;
    case 'take':
      return `${seatName(event.seat)} は ${tenantDef(data, event.tenantId).name}(${event.tenantId})を ${c(event.cell)} に迎えた`;
    case 'intake_end':
      return `${seatName(event.seat)} は入居を終えた${event.auto ? '(迎えられる組がない)' : ''}`;
    case 'moved_to_back':
      return `${seatName(event.seat)} は受付順の最後尾へ(${event.order.map(seatName).join('→')})`;
    case 'pass':
      return `${seatName(event.seat)} はパスした${event.auto ? '(迎えられる組がない)' : ''}`;
    case 'income':
      return `${seatName(event.seat)} の収入: 基本 ${event.base} + 家賃 ${event.rent}`;
    case 'tenants_arrived':
      return `予告から募集へ: ${event.tenantIds.join('、') || 'なし'}`;
    case 'tenants_departed':
      return `募集の上限を超えて去った: ${event.tenantIds.join('、')}`;
    case 'preview':
      return `新しい予告: ${event.tenantIds.join('、') || 'なし'}`;
    case 'contract_revealed':
      return `公募「${contractDef(data, event.key).name}」が公開された`;
    case 'game_over':
      return '終局';
  }
};

/** 席 seat に出す出来事の列。自分が引いたカードは個体IDの行だけにする(枚数の行と重ねない)。 */
export const displayEvents = (events: readonly GameEvent[], seat: number): GameEvent[] => {
  const ownDraws = new Set(events.filter((e) => e.type === 'card_drawn' && e.seat === seat).map((e) => (e.type === 'card_drawn' ? e.seat : -1)));
  return events.filter((e) => !(e.type === 'cards_drawn' && ownDraws.has(e.seat) && e.count > 0));
};
