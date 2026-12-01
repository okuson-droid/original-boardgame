// rules.md v0.3 3.7.4 の公募20件である(v0.2 で6件の条件を下げ、v0.3 で駅前商店街・駅裏の工場の距離を広げた。claude/tuning_log.md T-003・T-006)。
// キーは対局の記録に残るので変えない(docs/dev/data-keys.md)。
import type { ContractDef } from './types';

export const CONTRACTS = [
  {
    key: 'residential_district',
    name: '住宅街',
    condition: { kind: 'residential_district', count: 4 },
    text: '自分の住宅を4つ持つ',
  },
  {
    key: 'park_city',
    name: '公園都市',
    condition: { kind: 'park_city', count: 3 },
    text: '自分の公共の建物を3つ持つ',
  },
  {
    key: 'commerce_industry',
    name: '商工の街',
    condition: { kind: 'commerce_industry', count: 2 },
    text: '自分の店と自分の工場を2つずつ持つ',
  },
  {
    key: 'industrial_park',
    name: '工業団地',
    condition: { kind: 'industrial_park', count: 1 },
    text: '隣接する自分の工場の組を1つ持つ',
  },
  {
    key: 'row_houses',
    name: '家並み',
    condition: { kind: 'row_houses', length: 3 },
    text: '同じ行または列で連続する3区画が、すべて自分の住宅である',
  },
  {
    key: 'avenue',
    name: '大通り',
    condition: { kind: 'avenue', length: 3 },
    text: '同じ行または列で連続する3区画が、すべて自分の道である',
  },
  {
    key: 'crossroads',
    name: '交差点',
    condition: { kind: 'crossroads', count: 1 },
    text: '隣接する4区画がすべて道(持ち主は問わない)である、自分の道を1つ持つ',
  },
  {
    key: 'plaza',
    name: '憩いの広場',
    condition: { kind: 'plaza', count: 1 },
    text: '隣接する4区画がすべて建物(持ち主は問わない)である、自分の公共の建物を1つ持つ',
  },
  {
    key: 'green_residential',
    name: '緑の住宅地',
    condition: { kind: 'green_residential', count: 2 },
    text: '緑の特性を持つ建物か史跡に隣接する、自分の住宅を2つ持つ',
  },
  {
    key: 'work_near_home',
    name: '職住近接',
    condition: { kind: 'work_near_home', distance: 2, count: 2 },
    text: '自分の工場のどれか1つについて、そこから2区画以内に自分の住宅が2つある',
  },
  {
    key: 'mixed_block',
    name: '混在の街区',
    condition: { kind: 'mixed_block' },
    text: '自分の住宅・店・工場・公共の建物を1つずつ選んで、4つが隣接でひとつながりになる組がある',
  },
  {
    key: 'station_shops',
    name: '駅前商店街',
    condition: { kind: 'station_shops', distance: 3, count: 2 },
    text: '駅から3区画以内に、自分の店を2つ持つ',
  },
  {
    key: 'station_factories',
    name: '駅裏の工場',
    condition: { kind: 'station_factories', distance: 3, count: 2 },
    text: '駅から3区画以内に、自分の工場を2つ持つ',
  },
  {
    key: 'two_gateways',
    name: '二つの玄関',
    condition: { kind: 'two_gateways', distance: 2, count: 2 },
    text: '2つの駅のそれぞれについて、2区画以内に自分の建物を2つずつ持つ',
  },
  {
    key: 'east_west_link',
    name: '東西連絡',
    condition: { kind: 'east_west_link', roads: 5 },
    text: '2つの駅が道でつながっていて、自分の道を5つ以上持つ',
  },
  {
    key: 'bridges',
    name: '架け橋',
    condition: { kind: 'bridges', count: 2 },
    text: '自分の橋を2つ持つ',
  },
  {
    key: 'both_banks',
    name: '対岸開発',
    condition: { kind: 'both_banks', count: 3 },
    text: '両岸のそれぞれに、自分の建物を3つずつ持つ',
  },
  {
    key: 'riverside_parks',
    name: '川辺の公園',
    condition: { kind: 'riverside_parks', count: 2 },
    text: '川に隣接する自分の公共の建物を2つ持つ',
  },
  {
    key: 'hilltop_town',
    name: '丘の上の街',
    condition: { kind: 'hilltop_town', count: 2 },
    text: '丘の上に自分の住宅を2つ持つ',
  },
  {
    key: 'temple_town',
    name: '門前町',
    condition: { kind: 'temple_town', count: 1 },
    text: '史跡に隣接する自分の店を1つ持つ',
  },
] as const satisfies readonly ContractDef[];

export type ContractKey = (typeof CONTRACTS)[number]['key'];
