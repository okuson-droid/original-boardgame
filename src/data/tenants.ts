// rules.md v0.5 3.6.3 の入居者17種である(v0.3 で駅からの距離の好みを1ずつ広げ、v0.5 で枚数を改めた。claude/tuning_log.md T-006・T-011)。
// キーは対局の記録に残るので変えない(docs/dev/data-keys.md)。
import type { TenantDef } from './types';

const NO_PREFERENCE = { kind: 'none', text: 'なし' } as const;

export const TENANTS = [
  {
    key: 'student',
    name: '学生',
    tenantType: 'resident',
    rent: 1,
    preference: NO_PREFERENCE,
    copies: 8,
  },
  {
    key: 'office_worker',
    name: '会社員',
    tenantType: 'resident',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'withinStation', distance: 4 }],
      text: '駅から4区画以内',
    },
    copies: 5,
  },
  {
    key: 'family',
    name: '家族',
    tenantType: 'resident',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'adjacentToTrait', trait: 'green' }],
      text: '緑の特性を持つ建物に隣接',
    },
    copies: 5,
  },
  {
    key: 'craftsman',
    name: '職人',
    tenantType: 'resident',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'categoryWithin', category: 'factory', distance: 2, count: 1 }],
      text: '2区画以内に工場がある',
    },
    copies: 2,
  },
  {
    key: 'wealthy',
    name: '資産家',
    tenantType: 'resident',
    rent: 4,
    preference: {
      kind: 'all',
      conditions: [
        { kind: 'buildingHasTrait', trait: 'view' },
        { kind: 'buildingIsCategory', category: 'house' },
        { kind: 'noTraitWithin', trait: 'pollution', distance: 2 },
      ],
      text: '眺望のある住宅で、2区画以内に公害の特性を持つ建物がない',
    },
    copies: 2,
  },
  {
    key: 'couple',
    name: '夫婦',
    tenantType: 'resident',
    rent: 3,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'onTerrain', terrain: 'hill' }],
      text: '丘の上',
    },
    copies: 2,
  },
  {
    key: 'angler',
    name: '釣り人',
    tenantType: 'resident',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'adjacentToTerrain', terrain: 'river' }],
      text: '川に隣接',
    },
    copies: 2,
  },
  {
    key: 'historian',
    name: '歴史家',
    tenantType: 'resident',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'adjacentToTerrain', terrain: 'monument' }],
      text: '史跡に隣接',
    },
    copies: 2,
  },
  {
    key: 'general_store',
    name: '雑貨屋',
    tenantType: 'shopkeeper',
    rent: 1,
    preference: NO_PREFERENCE,
    copies: 3,
  },
  {
    key: 'greengrocer',
    name: '八百屋',
    tenantType: 'shopkeeper',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'residentsWithin', distance: 2, count: 2 }],
      text: '2区画以内に住民が2人以上いる',
    },
    copies: 4,
  },
  {
    key: 'cafe',
    name: '喫茶店',
    tenantType: 'shopkeeper',
    rent: 2,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'categoryWithin', category: 'public', distance: 2, count: 1 }],
      text: '2区画以内に公共の建物がある',
    },
    copies: 2,
  },
  {
    key: 'department_store_operator',
    name: '百貨店',
    tenantType: 'shopkeeper',
    rent: 4,
    preference: {
      kind: 'all',
      conditions: [
        { kind: 'buildingHasTrait', trait: 'attraction' },
        { kind: 'buildingIsCategory', category: 'shop' },
        { kind: 'withinStation', distance: 3 },
      ],
      text: '集客のある店で、駅から3区画以内',
    },
    copies: 1,
  },
  {
    key: 'teahouse_keeper',
    name: '茶屋の主人',
    tenantType: 'shopkeeper',
    rent: 3,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'adjacentToTerrain', terrain: 'monument' }],
      text: '史跡に隣接',
    },
    copies: 2,
  },
  {
    key: 'workshop_owner',
    name: '町工場主',
    tenantType: 'business',
    rent: 2,
    preference: NO_PREFERENCE,
    copies: 5,
  },
  {
    key: 'wholesaler',
    name: '問屋',
    tenantType: 'business',
    rent: 3,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'withinStation', distance: 4 }],
      text: '駅から4区画以内',
    },
    copies: 3,
  },
  {
    key: 'manufacturer',
    name: '製作所',
    tenantType: 'business',
    rent: 4,
    preference: {
      kind: 'all',
      conditions: [
        { kind: 'buildingHasTrait', trait: 'large' },
        { kind: 'buildingIsCategory', category: 'factory' },
        { kind: 'residentsWithin', distance: 2, count: 3 },
      ],
      text: '大型の工場で、2区画以内に住民が3人以上いる',
    },
    copies: 1,
  },
  {
    key: 'warehousing',
    name: '倉庫業',
    tenantType: 'business',
    rent: 3,
    preference: {
      kind: 'all',
      conditions: [{ kind: 'adjacentToTerrain', terrain: 'river' }],
      text: '川に隣接',
    },
    copies: 1,
  },
] as const satisfies readonly TenantDef[];

export type TenantKey = (typeof TENANTS)[number]['key'];
