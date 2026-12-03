// 第3段階の単体テスト用の固定データである。src/data/ の写し(DATA_VERSION 86dd27455ec15e35)であり、
// src/data/ を調整しても変わらない。いまのデータでの検査は npm run test:live で行う。
import type { GameData } from '../../../src/data';

export const FULL_DATA: GameData = {
  "constants": {
    "playerCount": {
      "min": 3,
      "max": 4
    },
    "rounds": 8,
    "actionPointsPerRound": 3,
    "declareActionCost": 1,
    "startingMoney": 8,
    "baseIncome": 2,
    "startingHandSize": 7,
    "drawPerBuilding": 1,
    "tenantsPerRoundPerPlayer": 1,
    "recruitLimitPerPlayer": 2,
    "previewRounds": 1,
    "contractsPerGame": 8,
    "contractsOpenAtStart": 2,
    "contractRevealRounds": {
      "min": 1,
      "max": 6
    },
    "contractsRevealedPerRound": 1,
    "contractPoints": 4,
    "roadCost": 1,
    "bridgeCost": 3,
    "hillSurcharge": 1,
    "redesignSurcharge": 1,
    "evictionPremium": 2,
    "moneyPerPoint": 3,
    "boardSize": {
      "3": 9,
      "4": 10
    },
    "hillCells": {
      "min": 4,
      "max": 6
    },
    "monumentCells": {
      "3": 3,
      "4": 4
    },
    "minStationDistance": 5,
    "noBuildingsNextToStation": false,
    "rotateOrderEachRound": false,
    "roadsConnectThroughBuildings": false,
    "evictOnlyForBuildings": false,
    "roadPointsMaxPerRoad": 0,
    "evictOnlyEmpty": false,
    "roadPointsOwnBuildingsOnly": false,
    "redesignMaxDistance": 0,
    "moneyPointsMax": 0,
    "builderIntakeNewOnly": false,
    "extraActionCost": 0,
    "swapActionCost": 0
  },
  "boardGeneration": {
    "riverLengthExtra": 4,
    "bankMinShareDivisor": 4,
    "stationMinPlainNeighbors": 2
  },
  "cards": [
    {
      "key": "nagaya",
      "name": "長屋",
      "category": "house",
      "cost": 2,
      "actions": 1,
      "placement": {
        "kind": "none",
        "text": "なし"
      },
      "capacity": {
        "tenantType": "resident",
        "count": 1
      },
      "points": 2,
      "traits": [],
      "copies": 12
    },
    {
      "key": "apartment",
      "name": "アパート",
      "category": "house",
      "cost": 5,
      "actions": 2,
      "placement": {
        "kind": "none",
        "text": "なし"
      },
      "capacity": {
        "tenantType": "resident",
        "count": 2
      },
      "points": 4,
      "traits": [],
      "copies": 8
    },
    {
      "key": "mansion",
      "name": "邸宅",
      "category": "house",
      "cost": 6,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTrait",
            "trait": "green"
          }
        ],
        "text": "緑の特性を持つ建物に隣接"
      },
      "capacity": {
        "tenantType": "resident",
        "count": 1
      },
      "points": 5,
      "traits": [
        "view"
      ],
      "copies": 4
    },
    {
      "key": "tower",
      "name": "タワーマンション",
      "category": "house",
      "cost": 9,
      "actions": 4,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "withinStation",
            "distance": 3
          }
        ],
        "text": "駅から3区画以内"
      },
      "capacity": {
        "tenantType": "resident",
        "count": 4
      },
      "points": 8,
      "traits": [
        "view",
        "large"
      ],
      "copies": 4
    },
    {
      "key": "store",
      "name": "商店",
      "category": "shop",
      "cost": 3,
      "actions": 1,
      "placement": {
        "kind": "none",
        "text": "なし"
      },
      "capacity": {
        "tenantType": "shopkeeper",
        "count": 1
      },
      "points": 2,
      "traits": [],
      "copies": 9
    },
    {
      "key": "market",
      "name": "市場",
      "category": "shop",
      "cost": 5,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentRoadsAtLeast",
            "count": 2
          }
        ],
        "text": "道2つ以上に隣接"
      },
      "capacity": {
        "tenantType": "shopkeeper",
        "count": 2
      },
      "points": 3,
      "traits": [
        "attraction"
      ],
      "copies": 5
    },
    {
      "key": "department_store",
      "name": "百貨店ビル",
      "category": "shop",
      "cost": 8,
      "actions": 3,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "withinStation",
            "distance": 2
          }
        ],
        "text": "駅から2区画以内"
      },
      "capacity": {
        "tenantType": "shopkeeper",
        "count": 2
      },
      "points": 6,
      "traits": [
        "attraction",
        "large"
      ],
      "copies": 3
    },
    {
      "key": "temple_teahouse",
      "name": "門前の茶屋",
      "category": "shop",
      "cost": 4,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "monument"
          }
        ],
        "text": "史跡に隣接"
      },
      "capacity": {
        "tenantType": "shopkeeper",
        "count": 1
      },
      "points": 4,
      "traits": [
        "attraction"
      ],
      "copies": 3
    },
    {
      "key": "workshop",
      "name": "町工場",
      "category": "factory",
      "cost": 3,
      "actions": 1,
      "placement": {
        "kind": "none",
        "text": "なし"
      },
      "capacity": {
        "tenantType": "business",
        "count": 1
      },
      "points": 1,
      "traits": [
        "pollution"
      ],
      "copies": 7
    },
    {
      "key": "warehouse",
      "name": "倉庫",
      "category": "factory",
      "cost": 4,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "withinStation",
            "distance": 3
          }
        ],
        "text": "駅から3区画以内"
      },
      "capacity": {
        "tenantType": "business",
        "count": 1
      },
      "points": 3,
      "traits": [],
      "copies": 4
    },
    {
      "key": "large_factory",
      "name": "大工場",
      "category": "factory",
      "cost": 8,
      "actions": 3,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "notAdjacentToCategory",
            "category": "house"
          }
        ],
        "text": "住宅に隣接しない"
      },
      "capacity": {
        "tenantType": "business",
        "count": 2
      },
      "points": 5,
      "traits": [
        "pollution",
        "large"
      ],
      "copies": 3
    },
    {
      "key": "riverside_warehouse",
      "name": "川辺の倉庫",
      "category": "factory",
      "cost": 5,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "river"
          }
        ],
        "text": "川に隣接"
      },
      "capacity": {
        "tenantType": "business",
        "count": 2
      },
      "points": 3,
      "traits": [],
      "copies": 2
    },
    {
      "key": "watermill",
      "name": "水車工場",
      "category": "factory",
      "cost": 6,
      "actions": 3,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "river"
          }
        ],
        "text": "川に隣接"
      },
      "capacity": {
        "tenantType": "business",
        "count": 2
      },
      "points": 4,
      "traits": [
        "large"
      ],
      "copies": 2
    },
    {
      "key": "park",
      "name": "公園",
      "category": "public",
      "cost": 2,
      "actions": 1,
      "placement": {
        "kind": "none",
        "text": "なし"
      },
      "capacity": null,
      "points": 1,
      "traits": [
        "green"
      ],
      "copies": 9
    },
    {
      "key": "library",
      "name": "図書館",
      "category": "public",
      "cost": 5,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "withinStation",
            "distance": 3
          }
        ],
        "text": "駅から3区画以内"
      },
      "capacity": null,
      "points": 4,
      "traits": [
        "green"
      ],
      "copies": 3
    },
    {
      "key": "observatory",
      "name": "展望台",
      "category": "public",
      "cost": 4,
      "actions": 2,
      "placement": {
        "kind": "all",
        "conditions": [
          {
            "kind": "onTerrain",
            "terrain": "hill"
          }
        ],
        "text": "丘の上"
      },
      "capacity": null,
      "points": 3,
      "traits": [
        "green"
      ],
      "copies": 2
    }
  ],
  "tenants": [
    {
      "key": "student",
      "name": "学生",
      "tenantType": "resident",
      "rent": 1,
      "preference": {
        "kind": "none",
        "text": "なし"
      },
      "copies": 6
    },
    {
      "key": "office_worker",
      "name": "会社員",
      "tenantType": "resident",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "withinStation",
            "distance": 3
          }
        ],
        "text": "駅から3区画以内"
      },
      "copies": 5
    },
    {
      "key": "family",
      "name": "家族",
      "tenantType": "resident",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTrait",
            "trait": "green"
          }
        ],
        "text": "緑の特性を持つ建物に隣接"
      },
      "copies": 5
    },
    {
      "key": "craftsman",
      "name": "職人",
      "tenantType": "resident",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "categoryWithin",
            "category": "factory",
            "distance": 2,
            "count": 1
          }
        ],
        "text": "2区画以内に工場がある"
      },
      "copies": 2
    },
    {
      "key": "wealthy",
      "name": "資産家",
      "tenantType": "resident",
      "rent": 4,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "buildingHasTrait",
            "trait": "view"
          },
          {
            "kind": "buildingIsCategory",
            "category": "house"
          },
          {
            "kind": "noTraitWithin",
            "trait": "pollution",
            "distance": 2
          }
        ],
        "text": "眺望のある住宅で、2区画以内に公害の特性を持つ建物がない"
      },
      "copies": 2
    },
    {
      "key": "couple",
      "name": "夫婦",
      "tenantType": "resident",
      "rent": 3,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "onTerrain",
            "terrain": "hill"
          }
        ],
        "text": "丘の上"
      },
      "copies": 2
    },
    {
      "key": "angler",
      "name": "釣り人",
      "tenantType": "resident",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "river"
          }
        ],
        "text": "川に隣接"
      },
      "copies": 2
    },
    {
      "key": "historian",
      "name": "歴史家",
      "tenantType": "resident",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "monument"
          }
        ],
        "text": "史跡に隣接"
      },
      "copies": 2
    },
    {
      "key": "general_store",
      "name": "雑貨屋",
      "tenantType": "shopkeeper",
      "rent": 1,
      "preference": {
        "kind": "none",
        "text": "なし"
      },
      "copies": 3
    },
    {
      "key": "greengrocer",
      "name": "八百屋",
      "tenantType": "shopkeeper",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "residentsWithin",
            "distance": 2,
            "count": 2
          }
        ],
        "text": "2区画以内に住民が2人以上いる"
      },
      "copies": 4
    },
    {
      "key": "cafe",
      "name": "喫茶店",
      "tenantType": "shopkeeper",
      "rent": 2,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTrait",
            "trait": "green"
          }
        ],
        "text": "緑の特性を持つ建物に隣接"
      },
      "copies": 2
    },
    {
      "key": "department_store_operator",
      "name": "百貨店",
      "tenantType": "shopkeeper",
      "rent": 4,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "buildingHasTrait",
            "trait": "attraction"
          },
          {
            "kind": "buildingIsCategory",
            "category": "shop"
          },
          {
            "kind": "withinStation",
            "distance": 2
          }
        ],
        "text": "集客のある店で、駅から2区画以内"
      },
      "copies": 1
    },
    {
      "key": "teahouse_keeper",
      "name": "茶屋の主人",
      "tenantType": "shopkeeper",
      "rent": 3,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "monument"
          }
        ],
        "text": "史跡に隣接"
      },
      "copies": 2
    },
    {
      "key": "workshop_owner",
      "name": "町工場主",
      "tenantType": "business",
      "rent": 2,
      "preference": {
        "kind": "none",
        "text": "なし"
      },
      "copies": 5
    },
    {
      "key": "wholesaler",
      "name": "問屋",
      "tenantType": "business",
      "rent": 3,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "withinStation",
            "distance": 3
          }
        ],
        "text": "駅から3区画以内"
      },
      "copies": 3
    },
    {
      "key": "manufacturer",
      "name": "製作所",
      "tenantType": "business",
      "rent": 4,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "buildingHasTrait",
            "trait": "large"
          },
          {
            "kind": "buildingIsCategory",
            "category": "factory"
          },
          {
            "kind": "residentsWithin",
            "distance": 2,
            "count": 3
          }
        ],
        "text": "大型の工場で、2区画以内に住民が3人以上いる"
      },
      "copies": 2
    },
    {
      "key": "warehousing",
      "name": "倉庫業",
      "tenantType": "business",
      "rent": 3,
      "preference": {
        "kind": "all",
        "conditions": [
          {
            "kind": "adjacentToTerrain",
            "terrain": "river"
          }
        ],
        "text": "川に隣接"
      },
      "copies": 2
    }
  ],
  "contracts": [
    {
      "key": "residential_district",
      "name": "住宅街",
      "condition": {
        "kind": "residential_district",
        "count": 5
      },
      "text": "自分の住宅を5つ持つ"
    },
    {
      "key": "park_city",
      "name": "公園都市",
      "condition": {
        "kind": "park_city",
        "count": 3
      },
      "text": "自分の公共の建物を3つ持つ"
    },
    {
      "key": "commerce_industry",
      "name": "商工の街",
      "condition": {
        "kind": "commerce_industry",
        "count": 2
      },
      "text": "自分の店と自分の工場を2つずつ持つ"
    },
    {
      "key": "industrial_park",
      "name": "工業団地",
      "condition": {
        "kind": "industrial_park",
        "count": 1
      },
      "text": "隣接する自分の工場の組を1つ持つ"
    },
    {
      "key": "row_houses",
      "name": "家並み",
      "condition": {
        "kind": "row_houses",
        "length": 3
      },
      "text": "同じ行または列で連続する3区画が、すべて自分の住宅である"
    },
    {
      "key": "avenue",
      "name": "大通り",
      "condition": {
        "kind": "avenue",
        "length": 4
      },
      "text": "同じ行または列で連続する4区画が、すべて自分の道である"
    },
    {
      "key": "crossroads",
      "name": "交差点",
      "condition": {
        "kind": "crossroads",
        "count": 1
      },
      "text": "隣接する4区画がすべて道(持ち主は問わない)である、自分の道を1つ持つ"
    },
    {
      "key": "plaza",
      "name": "憩いの広場",
      "condition": {
        "kind": "plaza",
        "count": 1
      },
      "text": "隣接する4区画がすべて建物(持ち主は問わない)である、自分の公共の建物を1つ持つ"
    },
    {
      "key": "green_residential",
      "name": "緑の住宅地",
      "condition": {
        "kind": "green_residential",
        "count": 3
      },
      "text": "緑の特性を持つ建物か史跡に隣接する、自分の住宅を3つ持つ"
    },
    {
      "key": "work_near_home",
      "name": "職住近接",
      "condition": {
        "kind": "work_near_home",
        "distance": 2,
        "count": 3
      },
      "text": "自分の工場のどれか1つについて、そこから2区画以内に自分の住宅が3つある"
    },
    {
      "key": "mixed_block",
      "name": "混在の街区",
      "condition": {
        "kind": "mixed_block"
      },
      "text": "自分の住宅・店・工場・公共の建物を1つずつ選んで、4つが隣接でひとつながりになる組がある"
    },
    {
      "key": "station_shops",
      "name": "駅前商店街",
      "condition": {
        "kind": "station_shops",
        "distance": 2,
        "count": 2
      },
      "text": "駅から2区画以内に、自分の店を2つ持つ"
    },
    {
      "key": "station_factories",
      "name": "駅裏の工場",
      "condition": {
        "kind": "station_factories",
        "distance": 2,
        "count": 2
      },
      "text": "駅から2区画以内に、自分の工場を2つ持つ"
    },
    {
      "key": "two_gateways",
      "name": "二つの玄関",
      "condition": {
        "kind": "two_gateways",
        "distance": 2,
        "count": 2
      },
      "text": "2つの駅のそれぞれについて、2区画以内に自分の建物を2つずつ持つ"
    },
    {
      "key": "east_west_link",
      "name": "東西連絡",
      "condition": {
        "kind": "east_west_link",
        "roads": 5
      },
      "text": "2つの駅が道でつながっていて、自分の道を5つ以上持つ"
    },
    {
      "key": "bridges",
      "name": "架け橋",
      "condition": {
        "kind": "bridges",
        "count": 2
      },
      "text": "自分の橋を2つ持つ"
    },
    {
      "key": "both_banks",
      "name": "対岸開発",
      "condition": {
        "kind": "both_banks",
        "count": 3
      },
      "text": "両岸のそれぞれに、自分の建物を3つずつ持つ"
    },
    {
      "key": "riverside_parks",
      "name": "川辺の公園",
      "condition": {
        "kind": "riverside_parks",
        "count": 2
      },
      "text": "川に隣接する自分の公共の建物を2つ持つ"
    },
    {
      "key": "hilltop_town",
      "name": "丘の上の街",
      "condition": {
        "kind": "hilltop_town",
        "count": 3
      },
      "text": "丘の上に自分の住宅を3つ持つ"
    },
    {
      "key": "temple_town",
      "name": "門前町",
      "condition": {
        "kind": "temple_town",
        "count": 2
      },
      "text": "史跡に隣接する自分の店を2つ持つ"
    }
  ]
};
