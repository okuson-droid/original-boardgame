// 第2段階の単体テスト用の固定データである。条件のないカードと入居者だけを持つ。
// 値は rules.md v0.1 の 3.5.4・3.6.3・13章・3.3.2 の写しであり、src/data/ の調整に左右されない。
import type { GameData } from '../../../src/data';

const NONE = { kind: 'none', text: 'なし' } as const;

export const FIXTURE_DATA: GameData = {
  constants: {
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
    contractPoints: 4,
    roadCost: 1,
    bridgeCost: 3,
    hillSurcharge: 1,
    redesignSurcharge: 1,
    evictionPremium: 2,
    moneyPerPoint: 3,
    boardSize: { 3: 9, 4: 10 },
    hillCells: { min: 4, max: 6 },
    monumentCells: { 3: 3, 4: 4 },
    minStationDistance: 5,
    noBuildingsNextToStation: false,
    rotateOrderEachRound: false,
  },
  boardGeneration: { riverLengthExtra: 4, bankMinShareDivisor: 4, stationMinPlainNeighbors: 2 },
  cards: [
    { key: 'nagaya', name: '長屋', category: 'house', cost: 2, actions: 1, placement: NONE, capacity: { tenantType: 'resident', count: 1 }, points: 2, traits: [], copies: 12 },
    { key: 'apartment', name: 'アパート', category: 'house', cost: 5, actions: 2, placement: NONE, capacity: { tenantType: 'resident', count: 2 }, points: 4, traits: [], copies: 8 },
    { key: 'store', name: '商店', category: 'shop', cost: 3, actions: 1, placement: NONE, capacity: { tenantType: 'shopkeeper', count: 1 }, points: 2, traits: [], copies: 9 },
    { key: 'workshop', name: '町工場', category: 'factory', cost: 3, actions: 1, placement: NONE, capacity: { tenantType: 'business', count: 1 }, points: 1, traits: ['pollution'], copies: 7 },
    { key: 'park', name: '公園', category: 'public', cost: 2, actions: 1, placement: NONE, capacity: null, points: 1, traits: ['green'], copies: 9 },
  ],
  tenants: [
    { key: 'student', name: '学生', tenantType: 'resident', rent: 1, preference: NONE, copies: 6 },
    { key: 'general_store', name: '雑貨屋', tenantType: 'shopkeeper', rent: 1, preference: NONE, copies: 3 },
    { key: 'workshop_owner', name: '町工場主', tenantType: 'business', rent: 2, preference: NONE, copies: 5 },
  ],
  contracts: [
    { key: 'residential_district', name: '住宅街', condition: { kind: 'residential_district', count: 5 }, text: '自分の住宅を5つ持つ' },
    { key: 'park_city', name: '公園都市', condition: { kind: 'park_city', count: 3 }, text: '自分の公共の建物を3つ持つ' },
    { key: 'commerce_industry', name: '商工の街', condition: { kind: 'commerce_industry', count: 2 }, text: '自分の店と自分の工場を2つずつ持つ' },
    { key: 'industrial_park', name: '工業団地', condition: { kind: 'industrial_park', count: 1 }, text: '隣接する自分の工場の組を1つ持つ' },
    { key: 'row_houses', name: '家並み', condition: { kind: 'row_houses', length: 3 }, text: '同じ行または列で連続する3区画が、すべて自分の住宅である' },
    { key: 'avenue', name: '大通り', condition: { kind: 'avenue', length: 4 }, text: '同じ行または列で連続する4区画が、すべて自分の道である' },
    { key: 'crossroads', name: '交差点', condition: { kind: 'crossroads', count: 1 }, text: '隣接する4区画がすべて道(持ち主は問わない)である、自分の道を1つ持つ' },
    { key: 'plaza', name: '憩いの広場', condition: { kind: 'plaza', count: 1 }, text: '隣接する4区画がすべて建物(持ち主は問わない)である、自分の公共の建物を1つ持つ' },
    { key: 'bridges', name: '架け橋', condition: { kind: 'bridges', count: 2 }, text: '自分の橋を2つ持つ' },
    { key: 'hilltop_town', name: '丘の上の街', condition: { kind: 'hilltop_town', count: 3 }, text: '丘の上に自分の住宅を3つ持つ' },
  ],
};
