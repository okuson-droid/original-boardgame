// データ層の型である。rules.md v0.1 の 3.5〜3.7 と 13章に対応する。
// 判定のコードは持たない(第3段階で src/game/ に書く)。

/** 空でない配列。 */
export type NonEmptyArray<T> = readonly [T, ...T[]];

/** 人数(rules.md 13章: 3〜4)。 */
export type PlayerCount = 3 | 4;

/** 建物の系統(3.5.2)。 */
export type Category = 'house' | 'shop' | 'factory' | 'public';

/** 特性(3.5.2): 緑・公害・眺望・集客・大型。 */
export type Trait = 'green' | 'pollution' | 'view' | 'attraction' | 'large';

/** 入居者の種類(3.6.2): 住民・商店主・事業者。 */
export type TenantType = 'resident' | 'shopkeeper' | 'business';

/** 隣接を問う地形(3.2): 川・史跡。 */
export type AdjacentTerrain = 'river' | 'monument';

/** 「上」を問う地形(3.2): 丘。 */
export type OnTerrain = 'hill';

/**
 * 区画についての条件。立地条件と入居者の好みの両方で使う。
 * 距離はすべて rules.md 2.9・2.10 の数え方による。
 */
export type SiteCondition =
  /** 駅からN区画以内(2.10)。 */
  | { readonly kind: 'withinStation'; readonly distance: number }
  /** 指定の特性を持つ建物に隣接。 */
  | { readonly kind: 'adjacentToTrait'; readonly trait: Trait }
  /** 指定の地形(川・史跡)に隣接。 */
  | { readonly kind: 'adjacentToTerrain'; readonly terrain: AdjacentTerrain }
  /** 指定の地形(丘)の上。 */
  | { readonly kind: 'onTerrain'; readonly terrain: OnTerrain }
  /** 道にN個以上隣接(3.5.5: 橋を含み、駅までのつながりを問わない)。 */
  | { readonly kind: 'adjacentRoadsAtLeast'; readonly count: number }
  /** 指定の系統の建物に隣接しない(3.5.5)。 */
  | { readonly kind: 'notAdjacentToCategory'; readonly category: Category }
  /** N区画以内に指定の系統の建物がM個以上ある。 */
  | {
      readonly kind: 'categoryWithin';
      readonly category: Category;
      readonly distance: number;
      readonly count: number;
    }
  /** N区画以内に指定の特性を持つ建物がない。 */
  | { readonly kind: 'noTraitWithin'; readonly trait: Trait; readonly distance: number }
  /** N区画以内に住民がM人以上いる(3.6.4: 持ち主を問わない)。 */
  | { readonly kind: 'residentsWithin'; readonly distance: number; readonly count: number };

/** 入る建物についての条件。入居者の好みでだけ使う。 */
export type BuildingCondition =
  /** 入る建物が指定の特性を持つ(3.2.3: 丘の上の住宅は眺望を持つものとして扱う)。 */
  | { readonly kind: 'buildingHasTrait'; readonly trait: Trait }
  /** 入る建物が指定の系統である。 */
  | { readonly kind: 'buildingIsCategory'; readonly category: Category };

/** 好みで使える条件。 */
export type PreferenceCondition = SiteCondition | BuildingCondition;

/**
 * 条件の組み合わせ。「条件なし」か、列挙した条件をすべて満たすことを表す。
 * 表示用の文は rules.md の表の文をそのまま持つ。
 */
export type Requirement<C> =
  | { readonly kind: 'none'; readonly text: string }
  | { readonly kind: 'all'; readonly conditions: NonEmptyArray<C>; readonly text: string };

/** 立地条件(3.5.4)。 */
export type PlacementRequirement = Requirement<SiteCondition>;

/** 入居者の好み(3.6.3)。 */
export type Preference = Requirement<PreferenceCondition>;

/** 受け入れ(3.5.2)。公共の建物は null。 */
export type Capacity = { readonly tenantType: TenantType; readonly count: number };

/** 建物カードの種類(3.5.4)。 */
export type CardDef = {
  readonly key: string;
  readonly name: string;
  readonly category: Category;
  readonly cost: number;
  readonly actions: number;
  readonly placement: PlacementRequirement;
  readonly capacity: Capacity | null;
  readonly points: number;
  readonly traits: readonly Trait[];
  readonly copies: number;
};

/** 入居者の種類(3.6.3)。 */
export type TenantDef = {
  readonly key: string;
  readonly name: string;
  readonly tenantType: TenantType;
  readonly rent: number;
  readonly preference: Preference;
  readonly copies: number;
};

/**
 * 公募の条件(3.7.4)。20件それぞれが別の種類を持つ。
 * 数(個数・距離・長さ)は引数として持ち、データから変えられる。
 * 条件の意味は 3.7.3・3.7.4・3.7.5 の文による。
 */
export type ContractCondition =
  /** 住宅街: 自分の住宅を count つ持つ。 */
  | { readonly kind: 'residential_district'; readonly count: number }
  /** 公園都市: 自分の公共の建物を count つ持つ。 */
  | { readonly kind: 'park_city'; readonly count: number }
  /** 商工の街: 自分の店と自分の工場を count つずつ持つ。 */
  | { readonly kind: 'commerce_industry'; readonly count: number }
  /** 工業団地: 隣接する自分の工場の組を count つ持つ。 */
  | { readonly kind: 'industrial_park'; readonly count: number }
  /** 家並み: 同じ行または列で連続する length 区画が、すべて自分の住宅である。 */
  | { readonly kind: 'row_houses'; readonly length: number }
  /** 大通り: 同じ行または列で連続する length 区画が、すべて自分の道である。 */
  | { readonly kind: 'avenue'; readonly length: number }
  /** 交差点: 隣接する4区画がすべて道である、自分の道を count つ持つ。 */
  | { readonly kind: 'crossroads'; readonly count: number }
  /** 憩いの広場: 隣接する4区画がすべて建物である、自分の公共の建物を count つ持つ。 */
  | { readonly kind: 'plaza'; readonly count: number }
  /** 緑の住宅地: 緑の特性を持つ建物か史跡に隣接する、自分の住宅を count つ持つ。 */
  | { readonly kind: 'green_residential'; readonly count: number }
  /** 職住近接: 自分の工場のどれか1つから distance 区画以内に、自分の住宅が count つある。 */
  | { readonly kind: 'work_near_home'; readonly distance: number; readonly count: number }
  /** 混在の街区: 自分の住宅・店・工場・公共の建物を1つずつ選んで、隣接でひとつながりになる組がある。 */
  | { readonly kind: 'mixed_block' }
  /** 駅前商店街: 駅から distance 区画以内に、自分の店を count つ持つ。 */
  | { readonly kind: 'station_shops'; readonly distance: number; readonly count: number }
  /** 駅裏の工場: 駅から distance 区画以内に、自分の工場を count つ持つ。 */
  | { readonly kind: 'station_factories'; readonly distance: number; readonly count: number }
  /** 二つの玄関: 2つの駅のそれぞれについて、distance 区画以内に自分の建物を count つずつ持つ。 */
  | { readonly kind: 'two_gateways'; readonly distance: number; readonly count: number }
  /** 東西連絡: 2つの駅が道でつながっていて(3.7.5)、自分の道を roads つ以上持つ。 */
  | { readonly kind: 'east_west_link'; readonly roads: number }
  /** 架け橋: 自分の橋を count つ持つ。 */
  | { readonly kind: 'bridges'; readonly count: number }
  /** 対岸開発: 両岸のそれぞれに、自分の建物を count つずつ持つ。 */
  | { readonly kind: 'both_banks'; readonly count: number }
  /** 川辺の公園: 川に隣接する自分の公共の建物を count つ持つ。 */
  | { readonly kind: 'riverside_parks'; readonly count: number }
  /** 丘の上の街: 丘の上に自分の住宅を count つ持つ。 */
  | { readonly kind: 'hilltop_town'; readonly count: number }
  /** 門前町: 史跡に隣接する自分の店を count つ持つ。 */
  | { readonly kind: 'temple_town'; readonly count: number };

export type ContractKind = ContractCondition['kind'];

/** 公募(3.7.4)。キーは条件の種類と同じ文字列にする。 */
export type ContractDef = {
  readonly key: ContractKind;
  readonly name: string;
  readonly condition: ContractCondition;
  readonly text: string;
};

/** 人数ごとに違う値。 */
export type PerPlayerCount<T> = { readonly [P in PlayerCount]: T };

/** 範囲(両端を含む)。 */
export type IntRange = { readonly min: number; readonly max: number };

/** rules.md 13章の調整用の数値。 */
export type GameConstants = {
  /** 人数: 3〜4。 */
  readonly playerCount: IntRange;
  /** ラウンド数。 */
  readonly rounds: number;
  /** 1ラウンドの行動力。 */
  readonly actionPointsPerRound: number;
  /** 着工の宣言の行動力。 */
  readonly declareActionCost: number;
  /** 最初の資金。 */
  readonly startingMoney: number;
  /** 基本収入。 */
  readonly baseIncome: number;
  /** 最初の手札。 */
  readonly startingHandSize: number;
  /** 建物が建つたびに引く枚数。 */
  readonly drawPerBuilding: number;
  /** 毎ラウンドに来る入居者: 人数 × この値。 */
  readonly tenantsPerRoundPerPlayer: number;
  /** 募集の上限: 人数 × この値。 */
  readonly recruitLimitPerPlayer: number;
  /** 予告が見えるラウンド数。 */
  readonly previewRounds: number;
  /** 1対局で使う公募の数。 */
  readonly contractsPerGame: number;
  /** 開始時に公開する公募の数。 */
  readonly contractsOpenAtStart: number;
  /** 公募を1件ずつ公開するラウンド(両端を含む)。 */
  readonly contractRevealRounds: IntRange;
  /** 上のラウンドごとに公開する公募の数。 */
  readonly contractsRevealedPerRound: number;
  /** 公募の得点。 */
  readonly contractPoints: number;
  /** 道の費用。 */
  readonly roadCost: number;
  /** 橋の費用。 */
  readonly bridgeCost: number;
  /** 丘の割増。 */
  readonly hillSurcharge: number;
  /** 設計変更の追加費用。 */
  readonly redesignSurcharge: number;
  /** 立ち退き料の上乗せ。 */
  readonly evictionPremium: number;
  /** 資金から得点への換算: この額につき1点。 */
  readonly moneyPerPoint: number;
  /** 盤面の一辺。 */
  readonly boardSize: PerPlayerCount<number>;
  /** 丘の区画数。 */
  readonly hillCells: IntRange;
  /** 史跡の区画数。 */
  readonly monumentCells: PerPlayerCount<number>;
  /** 駅どうしの最小距離。 */
  readonly minStationDistance: number;
  /** 駅に隣接する区画には建物を建てられない(道と橋は置ける)。false なら制限しない。 */
  readonly noBuildingsNextToStation: boolean;
  /** 収入フェイズの始めに、受付順の先頭の席を最後尾へ移す。false なら移さない。 */
  readonly rotateOrderEachRound: boolean;
  /** 道は、駅・道・橋に加えて、建物に隣接する区画にも敷ける。false なら建物は道をつながない。 */
  readonly roadsConnectThroughBuildings: boolean;
  /** 立ち退きは建物の行動でだけ選べる(道の行動では選べない)。false なら道の行動でも選べる。 */
  readonly evictOnlyForBuildings: boolean;
  /** 道・橋1つあたりの得点の上限(11.4)。0 なら上限なし。 */
  readonly roadPointsMaxPerRoad: number;
  /** 立ち退かせられるのは入居者のいない建物だけ。false なら入居者の有無を問わない。 */
  readonly evictOnlyEmpty: boolean;
  /** 道の得点(11.4)は、自分の建物だけを数える。false なら持ち主を問わない。 */
  readonly roadPointsOwnBuildingsOnly: boolean;
  /** 設計変更の行き先は、もとの区画からこの区画数以内に限る(8.6.2)。0 なら制限しない。 */
  readonly redesignMaxDistance: number;
  /** 資金の得点(11.6)の上限。0 なら上限なし。 */
  readonly moneyPointsMax: number;
  /** 着工したプレイヤーの入居(9.2)で迎えられるのは、その着工で建てた建物だけ。false なら自分の空きのどれでも。 */
  readonly builderIntakeNewOnly: boolean;
  /** 設計フェイズに、この額の資金を払って行動力を1増やせる(1ラウンドに1回)。0 ならできない。 */
  readonly extraActionCost: number;
  /** 設計フェイズに、この行動力を使って手札1枚を捨て札にし、山札から1枚引ける。0 ならできない。 */
  readonly swapActionCost: number;
};

/**
 * rules.md 3.3.2 の盤面の生成条件にある数値。13章の表にはないが、
 * 数値をコードに直接書かないために、ここに持つ。
 */
export type BoardGenerationConstants = {
  /** (a) 川の区画数の上限: 盤面の一辺 + この値。下限は盤面の一辺。 */
  readonly riverLengthExtra: number;
  /** (b) 各岸の区画数の下限: 盤面全体の区画数 ÷ この値以上。 */
  readonly bankMinShareDivisor: number;
  /** (d) 各駅に隣接する区画のうち、平地であるべき数の下限。 */
  readonly stationMinPlainNeighbors: number;
};
