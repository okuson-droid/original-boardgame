import { describe, expect, it } from 'vitest';
import {
  BOARD_GENERATION_CONSTANTS,
  CARDS,
  CONTRACTS,
  DATA_VERSION,
  GAME_CONSTANTS,
  GAME_DATA,
  TENANTS,
  boardSizeFor,
  canonicalJson,
  dataVersionOf,
  monumentCellsFor,
  recruitLimitFor,
  tenantsPerRoundFor,
  type Category,
  type TenantType,
} from '../src/data';

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);

describe('建物カード', () => {
  // rules.md v0.1 3.5.4: 16種、山札80枚。
  it('16種で、枚数の合計が80である', () => {
    expect(CARDS).toHaveLength(16);
    expect(sum(CARDS.map((c) => c.copies))).toBe(80);
  });

  // rules.md v0.1 3.5.4: 立地条件が「なし」でないカードは11種。
  it('立地条件を持つカードが11種である', () => {
    expect(CARDS.filter((c) => c.placement.kind === 'all')).toHaveLength(11);
  });
});

describe('入居者', () => {
  // rules.md v0.1 3.6.3: 17種、山50枚。
  it('17種で、枚数の合計が50である', () => {
    expect(TENANTS).toHaveLength(17);
    expect(sum(TENANTS.map((t) => t.copies))).toBe(50);
  });

  // rules.md v0.1 3.6.3: 好みが「なし」でない入居者は14種。
  it('好みを持つ入居者が14種である', () => {
    expect(TENANTS.filter((t) => t.preference.kind === 'all')).toHaveLength(14);
  });
});

describe('公募', () => {
  // rules.md v0.1 3.7.1: 公募の山は20件。
  it('20件である', () => {
    expect(CONTRACTS).toHaveLength(20);
  });

  // rules.md v0.1 3.7.4: 20件それぞれが別の条件の種類を持つ。
  it('キーと条件の種類が一致し、種類が重複しない', () => {
    for (const contract of CONTRACTS) {
      expect(contract.condition.kind).toBe(contract.key);
    }
    expect(new Set(CONTRACTS.map((c) => c.condition.kind)).size).toBe(CONTRACTS.length);
  });
});

describe('キー', () => {
  // rules.md v0.1 3.5.4・3.6.3・3.7.4: 種類ごとに一意のキーを持つ(指示書 01 の 4)。
  it('カード・入居者・公募のキーが、それぞれの中でも全体でも重複しない', () => {
    const cardKeys = CARDS.map((c) => c.key);
    const tenantKeys = TENANTS.map((t) => t.key);
    const contractKeys = CONTRACTS.map((c) => c.key);
    expect(new Set(cardKeys).size).toBe(cardKeys.length);
    expect(new Set(tenantKeys).size).toBe(tenantKeys.length);
    expect(new Set(contractKeys).size).toBe(contractKeys.length);
    const all = [...cardKeys, ...tenantKeys, ...contractKeys];
    expect(new Set(all).size).toBe(all.length);
  });

  it('キーが英小文字・数字・下線だけからなる', () => {
    const all = [...CARDS, ...TENANTS, ...CONTRACTS].map((d) => d.key);
    for (const key of all) {
      expect(key).toMatch(/^[a-z][a-z0-9_]*$/);
    }
  });

  it('名前が重複しない', () => {
    const cardNames = CARDS.map((c) => c.name);
    const tenantNames = TENANTS.map((t) => t.name);
    const contractNames = CONTRACTS.map((c) => c.name);
    expect(new Set(cardNames).size).toBe(cardNames.length);
    expect(new Set(tenantNames).size).toBe(tenantNames.length);
    expect(new Set(contractNames).size).toBe(contractNames.length);
  });
});

describe('受け入れ', () => {
  // rules.md v0.1 3.6.2: 住民は住宅に、商店主は店に、事業者は工場に入る。3.5.2: 公共は受け入れない。
  const expected: Readonly<Record<Category, TenantType | null>> = {
    house: 'resident',
    shop: 'shopkeeper',
    factory: 'business',
    public: null,
  };

  it('受け入れの種類が系統と合っている', () => {
    for (const card of CARDS) {
      expect(card.capacity?.tenantType ?? null, card.key).toBe(expected[card.category]);
    }
  });

  it('受け入れの人数が1以上である', () => {
    for (const card of CARDS) {
      if (card.capacity !== null) {
        expect(card.capacity.count, card.key).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('13章の数値', () => {
  // rules.md v0.7 13章: 調整用の数値がすべて config.ts にある。
  it('すべての項目が rules.md の値で入っている', () => {
    expect(GAME_CONSTANTS).toEqual({
      playerCount: { min: 3, max: 4 }, // 人数
      rounds: 8, // ラウンド数
      actionPointsPerRound: 3, // 1ラウンドの行動力
      declareActionCost: 1, // 着工の宣言の行動力
      startingMoney: 8, // 最初の資金
      baseIncome: 2, // 基本収入
      startingHandSize: 7, // 最初の手札
      drawPerBuilding: 1, // 建物が建つたびに引く枚数
      tenantsPerRoundPerPlayer: 1, // 毎ラウンドに来る入居者: 人数ぶん
      recruitLimitPerPlayer: 2, // 募集の上限: 人数の2倍
      previewRounds: 1, // 予告が見えるラウンド数
      contractsPerGame: 8, // 1対局で使う公募
      contractsOpenAtStart: 2, // 開始時2
      contractRevealRounds: { min: 1, max: 6 }, // 第1〜第6ラウンド
      contractsRevealedPerRound: 1, // 1ずつ
      contractPoints: 3, // 公募の得点
      roadCost: 1, // 道の費用
      bridgeCost: 3, // 橋の費用
      hillSurcharge: 1, // 丘の割増
      redesignSurcharge: 1, // 設計変更の追加費用
      evictionPremium: 3, // 立ち退き料の上乗せ
      moneyPerPoint: 3, // 資金から得点への換算: 3で1点
      boardSize: { 3: 9, 4: 10 }, // 盤面の一辺
      hillCells: { min: 4, max: 6 }, // 丘の区画数
      monumentCells: { 3: 3, 4: 4 }, // 史跡の区画数
      minStationDistance: 5, // 駅どうしの最小距離
      noBuildingsNextToStation: true, // 駅に隣接する区画の建物: 建てられない(v0.2)
      rotateOrderEachRound: true, // 収入フェイズの始めの受付順の入れ替え: 先頭を最後尾へ(v0.2)
      roadsConnectThroughBuildings: true, // 道が建物に隣接する区画に敷けるか: 敷ける(v0.3)
      evictOnlyForBuildings: true, // 立ち退きを選べる行動: 建物の行動だけ(v0.3)
      roadPointsMaxPerRoad: 2, // 道・橋1つあたりの得点の上限(v0.3)
      evictOnlyEmpty: true, // 立ち退かせられる建物: 入居者のいない建物だけ(v0.4)
      roadPointsOwnBuildingsOnly: true, // 道の得点で数える建物: 自分の建物だけ(v0.4)
      redesignMaxDistance: 3, // 設計変更の行き先: もとの区画から3区画以内(v0.6)
      moneyPointsMax: 10, // 資金の得点の上限(v0.6)
      builderIntakeNewOnly: true, // 着工したプレイヤーの入居で迎えられる建物: 今回建てた建物だけ(v0.7)
      extraActionCost: 6, // 行動力を増やす費用(v0.7)
      swapActionCost: 0, // 手札を入れ替える行動力(調整中。0 はなし)
    });
  });

  // rules.md v0.7 13章: 1対局で使う公募 8 = 開始時2 + 第1〜第6ラウンドに1ずつ。
  it('公募の公開の数が、1対局で使う公募の数と合う', () => {
    const { contractsOpenAtStart, contractRevealRounds, contractsRevealedPerRound, contractsPerGame } =
      GAME_CONSTANTS;
    const revealRounds = contractRevealRounds.max - contractRevealRounds.min + 1;
    expect(contractsOpenAtStart + revealRounds * contractsRevealedPerRound).toBe(contractsPerGame);
    expect(contractsPerGame).toBeLessThanOrEqual(CONTRACTS.length);
  });

  // rules.md v0.1 3.1.1・3.3.2 (f)・5.3.3・5.3.4・13章: 人数ごとの値を人数から引ける。
  it('人数ごとの値を人数から引ける', () => {
    expect(boardSizeFor(3)).toBe(9);
    expect(boardSizeFor(4)).toBe(10);
    expect(monumentCellsFor(3)).toBe(3);
    expect(monumentCellsFor(4)).toBe(4);
    expect(tenantsPerRoundFor(3)).toBe(3);
    expect(tenantsPerRoundFor(4)).toBe(4);
    expect(recruitLimitFor(3)).toBe(6);
    expect(recruitLimitFor(4)).toBe(8);
  });
});

describe('3.3.2 の数値', () => {
  // rules.md v0.1 3.3.2 (a)(b)(d): 盤面の生成条件の数値が config.ts にある。
  it('すべての項目が rules.md の値で入っている', () => {
    expect(BOARD_GENERATION_CONSTANTS).toEqual({
      riverLengthExtra: 4, // (a) 川の区画数は一辺以上、一辺+4以下
      bankMinShareDivisor: 4, // (b) どちらの岸も盤面全体の4分の1以上
      stationMinPlainNeighbors: 2, // (d) 駅に隣接する平地が2つ以上
    });
  });
});

describe('DATA_VERSION', () => {
  it('16桁の16進であり、データ一式から決まる', () => {
    expect(DATA_VERSION).toMatch(/^[0-9a-f]{16}$/);
    expect(dataVersionOf(GAME_DATA)).toBe(DATA_VERSION);
  });

  it('数値を1つ変えると変わる', () => {
    const changed = { ...GAME_DATA, constants: { ...GAME_CONSTANTS, rounds: 9 } };
    expect(dataVersionOf(changed)).not.toBe(DATA_VERSION);
  });

  it('キーの並び順には左右されない', () => {
    expect(canonicalJson({ a: 1, b: [2, { d: 3, c: 4 }] })).toBe(
      canonicalJson({ b: [2, { c: 4, d: 3 }], a: 1 }),
    );
  });

  it('データ一式が JSON の往復で変わらない', () => {
    expect(JSON.parse(JSON.stringify(GAME_DATA))).toEqual(GAME_DATA);
  });
});
