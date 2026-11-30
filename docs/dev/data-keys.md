# データのキーの一覧

- 準拠するルール: `rules.md` v0.1
- 定義: `src/data/cards.ts`・`src/data/tenants.ts`・`src/data/contracts.ts`

キーは対局の記録に残る。一度定めたキーは変えない。名前や数値を改めてもキーはそのまま使い、種類を廃止したときはキーを再利用しない。キーはカード・入居者・公募の全体で重複させない(`tests/data.test.ts` で検査する)。

## 建物カード(3.5.4)

| キー | 名前 |
| --- | --- |
| `nagaya` | 長屋 |
| `apartment` | アパート |
| `mansion` | 邸宅 |
| `tower` | タワーマンション |
| `store` | 商店 |
| `market` | 市場 |
| `department_store` | 百貨店ビル |
| `temple_teahouse` | 門前の茶屋 |
| `workshop` | 町工場 |
| `warehouse` | 倉庫 |
| `large_factory` | 大工場 |
| `riverside_warehouse` | 川辺の倉庫 |
| `watermill` | 水車工場 |
| `park` | 公園 |
| `library` | 図書館 |
| `observatory` | 展望台 |

## 入居者(3.6.3)

| キー | 名前 |
| --- | --- |
| `student` | 学生 |
| `office_worker` | 会社員 |
| `family` | 家族 |
| `craftsman` | 職人 |
| `wealthy` | 資産家 |
| `couple` | 夫婦 |
| `angler` | 釣り人 |
| `historian` | 歴史家 |
| `general_store` | 雑貨屋 |
| `greengrocer` | 八百屋 |
| `cafe` | 喫茶店 |
| `department_store_operator` | 百貨店 |
| `teahouse_keeper` | 茶屋の主人 |
| `workshop_owner` | 町工場主 |
| `wholesaler` | 問屋 |
| `manufacturer` | 製作所 |
| `warehousing` | 倉庫業 |

入居者の百貨店は、建物カードの百貨店ビル(`department_store`)とキーを分けるため `department_store_operator` とした。

## 公募(3.7.4)

公募のキーは、条件の種類(`ContractCondition` の `kind`)と同じ文字列である。

| キー | 名前 |
| --- | --- |
| `residential_district` | 住宅街 |
| `park_city` | 公園都市 |
| `commerce_industry` | 商工の街 |
| `industrial_park` | 工業団地 |
| `row_houses` | 家並み |
| `avenue` | 大通り |
| `crossroads` | 交差点 |
| `plaza` | 憩いの広場 |
| `green_residential` | 緑の住宅地 |
| `work_near_home` | 職住近接 |
| `mixed_block` | 混在の街区 |
| `station_shops` | 駅前商店街 |
| `station_factories` | 駅裏の工場 |
| `two_gateways` | 二つの玄関 |
| `east_west_link` | 東西連絡 |
| `bridges` | 架け橋 |
| `both_banks` | 対岸開発 |
| `riverside_parks` | 川辺の公園 |
| `hilltop_town` | 丘の上の街 |
| `temple_town` | 門前町 |

## 列挙の値

| 区分 | キー |
| --- | --- |
| 系統(3.5.2) | `house` 住宅、`shop` 店、`factory` 工場、`public` 公共 |
| 特性(3.5.2) | `green` 緑、`pollution` 公害、`view` 眺望、`attraction` 集客、`large` 大型 |
| 入居者の種類(3.6.2) | `resident` 住民、`shopkeeper` 商店主、`business` 事業者 |
| 地形(3.2) | `river` 川、`hill` 丘、`monument` 史跡 |

## 条件の種類

立地条件と好みは、`kind: 'none'`(条件なし)か、`kind: 'all'`(列挙した条件をすべて満たす)で表す。`all` に並べる条件の種類は次のとおりである。

| 種類 | 引数 | 意味 | 使える所 |
| --- | --- | --- | --- |
| `withinStation` | `distance` | 駅からN区画以内 | 立地条件・好み |
| `adjacentToTrait` | `trait` | 指定の特性を持つ建物に隣接 | 立地条件・好み |
| `adjacentToTerrain` | `terrain`(`river`・`monument`) | 指定の地形に隣接 | 立地条件・好み |
| `onTerrain` | `terrain`(`hill`) | 指定の地形の上 | 立地条件・好み |
| `adjacentRoadsAtLeast` | `count` | 道にN個以上隣接 | 立地条件・好み |
| `notAdjacentToCategory` | `category` | 指定の系統の建物に隣接しない | 立地条件・好み |
| `categoryWithin` | `category`・`distance`・`count` | N区画以内に指定の系統の建物がM個以上ある | 立地条件・好み |
| `noTraitWithin` | `trait`・`distance` | N区画以内に指定の特性を持つ建物がない | 立地条件・好み |
| `residentsWithin` | `distance`・`count` | N区画以内に住民がM人以上いる | 立地条件・好み |
| `buildingHasTrait` | `trait` | 入る建物が指定の特性を持つ(丘の上の住宅は眺望を持つ) | 好みのみ |
| `buildingIsCategory` | `category` | 入る建物が指定の系統である | 好みのみ |
