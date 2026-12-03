# ゲームロジック

- 準拠するルール: `rules.md` v0.8(v0.8 はデータだけの変更で、ロジックは v0.7 と同じ)
- 実装: `src/game/`(公開の入口は `src/game/index.ts`)
- 現在の段階: 第3段階まで。全カード・全入居者・全公募で対局できる。

## モジュール

| ファイル | 内容 |
| --- | --- |
| `engine.ts` | `createGame`・`getOptions`・`applyMove`・`isGameOver`。準備、フェイズの進行、選択待ちの立て方 |
| `rules.ts` | 費用、つながり、重ね図、衝突の原因と解決手段、入居の組などの判定の部品。状態を変更しない |
| `conditions.ts` | 立地条件と好みの判定。条件の種類ごとに1つの関数を持つ |
| `contracts.ts` | 公募の条件の判定。20件の条件の種類ごとに1つの関数を持つ |
| `scoring.ts` | `finalScores` と得点の内訳 |
| `board.ts` | 盤面の生成と検査(`docs/dev/board-generation.md`) |
| `rng.ts` | シード付きの擬似乱数(mulberry32) |
| `cells.ts` | 区画の番号・名前・隣接・距離 |
| `view.ts` | `viewFor(state, seat)`。席に見せてよい情報だけを持つ |
| `queries.ts` | `overlay`・`roadCells`・`cardCells`・`intakePairs`・`scoreNow`・`contractStatus` |
| `history.ts` | `replay`・`isCheckpoint`・`undoLast` |
| `targets.ts` | `targetOf`(選択肢の対象)と `optionIdOf`(対象から選択肢) |
| `labels.ts` | `labelOf`(選択肢の日本語の文) |
| `explain.ts` | `explain`(選べない理由の文。表示専用) |

## state の形(`GameState`)

`GameState` は JSON に直列化できる。`applyMove` は引数を変更せず、変わらない部分(`config` と `board`)だけを新しい state と共有する。

| 項目 | 内容 |
| --- | --- |
| `config` | 人数と、使うデータ一式(`GameData`)。記録の再生に使う |
| `seed`・`rng` | 対局のシードと、擬似乱数の現在の状態 |
| `board` | 盤面。`terrain`(区画ごとの地形)、`stations`、`bank`(岸の番号、川は -1) |
| `round`・`phase` | ラウンド(1〜8)とフェイズ(`design`・`build`・`fill`・`over`) |
| `players` | 席ごとの資金・手札・図面の列(`plan`)・設計中の建物(`drafts`)・行動力・宣言・得た公募 |
| `order` | 受付順。席の番号の列 |
| `city` | 区画ごとに、街に建ったもの(道・橋・建物と入居者)か `null` |
| `history` | 街に建った順の履歴(12.1) |
| `cardDeck`・`tenantDeck` | 山札と入居者の山。先頭から引く |
| `preview`・`recruit`・`departed` | 予告、募集(先頭ほど古い)、上限を超えて去った入居者 |
| `contractDeck`・`openContracts`・`contractOwners` | 伏せてある公募、公開された公募、公募を得た席 |
| `designOrder`・`designIndex`・`designSnapshot` | 設計フェイズで処理する席の順と位置、フェイズ開始時の公開の数(I-001) |
| `build`・`fill` | 着工フェイズと空きへの入居の進み具合 |
| `pending` | 選択待ち `{ player, kind, options }`。終局後は `null` |
| `events` | 直前の `applyMove` で起きた出来事。`visibleTo` が席の番号なら、その席にだけ見せる |

区画は内部では番号(行×一辺+列、0始まり)で持ち、選択肢 ID と表示では名前(`c4`)で書く。

カードと入居者の個体IDは、種類のキーとデータの順の1始まりの通し番号である(`nagaya#1`〜`nagaya#12`)。図面の項目のIDは、席の英字(席0が `a`)と席ごとの1始まりの通し番号である(`b7`)。設計中の建物が図面の列に入っても ID は変わらない。

## 乱数の消費順

`createGame` は次の順に乱数を消費する。これ以降、乱数を使う場面はない。

1. 盤面の生成(`docs/dev/board-generation.md`)
2. 受付順: 席の番号の列を並べ替える
3. 公募: 20件のキーをデータの順に並べて並べ替え、先頭の8件を伏せた山にする。その先頭の2件を公開する
4. 入居者の山: 個体IDをデータの順に並べて並べ替える。先頭から人数ぶんを募集に、次の人数ぶんを予告に公開する
5. 建物カードの山札: 個体IDをデータの順に並べて並べ替える。席の番号の順に、各席が先頭から7枚ずつ引く

並べ替えは Fisher–Yates で、末尾から順に `nextInt(i + 1)` と交換する。

## 選択待ちの種類と選択肢 ID

選択肢 ID は対局の記録に残るので変えない。

| `kind` | 場面 | 選択肢 |
| --- | --- | --- |
| `design` | 設計フェイズ(5.1、6章) | `road:<区画>`、`draw:<カードの個体ID>:<区画>`、`work:<設計中の建物のID>`、`contract:<公募のキー>`、`buy`(v0.7)、`declare`、`cancel:<図面の項目のID>`、`done` |
| `execute` | 着工で実行できる行動(8.3.1) | `exec`、`withdraw` |
| `conflict` | 衝突(8.5) | `withdraw`、`redesign:<区画>`、`evict` |
| `intake` | 着工したプレイヤーの入居(9.2) | `take:<入居者の個体ID>:<区画>`、`stop` |
| `fill` | 空きへの入居(9.3) | `take:<入居者の個体ID>:<区画>`、`pass` |

選択肢の並びは決定的である。設計では、道(区画の順)、建物(手札の順、区画の順)、設計を進める(設計中の順)、公募(公開された順)、宣言、取り消し(列の順、設計中の順)、終了の順に並ぶ。入居では、募集の順(古い順)、区画の順に並ぶ。

### 進行の決まり

- 設計フェイズは、ラウンド開始時の受付順に1席ずつ `done` まで処理する(I-001)。
- 着工フェイズは、宣言した席を受付順の前から処理する。1席について、図面の列を先頭から処理し、入居を終え、最後尾へ移してから次の席に移る(5.2.2、10.3)。
- 空きへの入居は、その時点の受付順の前から、1人迎えるかパスするごとに次の席へ移る。パスした席は飛ばす(9.3)。
- 収入フェイズは自動で進める。第8ラウンドは空きへの入居の後に終局する(5.0)。

### 自動で進める場面(I-003)

選べる手段が1つしかない場面では選択待ちを立てず、出来事に `auto: true` を付けて記録する。

- 衝突で、設計変更の区画が1つもなく、立ち退きも選べない(撤回だけ)。費用を払えない衝突は必ずこれに当たる。
- 着工したプレイヤーの入居で、迎えられる組がない(`intake_end`)。
- 空きへの入居で、迎えられる組がない(`pass`)。
- 着工での公募の行動(8.4)。得られれば `contract_gained`、得られなければ原因 `contract` で撤回する。

## 出来事

`events` の各項目は `type` で区別する。設計フェイズの出来事(`design_*`)と、引いたカードの個体ID(`card_drawn`)は本人にだけ見せる。引いた枚数は `cards_drawn` で全員に見せる。他はすべて公開である。

## チェックポイント

`isCheckpoint(before, after)` が真の手は、`undoLast` で取り消せない。

- 乱数の状態が変わった。
- 山札・入居者の山・伏せた公募の山の枚数が変わった(非公開情報の公開)。
- フェイズかラウンドが変わった(着工の宣言の公開を含む)。
- 選択権が他の席に移った。

`undoLast(config, seed, moves)` は、最後の1手がチェックポイントでなければ、それを除いた手の列を返す。チェックポイントなら `null` を返す。

## 表示用の情報(`viewFor`)

`viewFor(state, seat)` は、12.1 の公開情報と、その席の 12.2 の非公開情報だけを持つ。`seat` が -1 なら公開情報だけを返す。

- 他の席の手札・図面・設計中の建物は、数だけを見せる。設計フェイズの間は、その数をフェイズ開始時の値にする(I-001)。
- 着工の宣言は、設計フェイズの間は本人にだけ見せる。
- 選択肢は、選択待ちの席にだけ見せる。
- 山札・入居者の山の並び、伏せてある公募は、枚数だけを見せる(12.3)。

## 条件の種類(`conditions.ts`)

立地条件(3.5.4)と入居者の好み(3.6.3)は、データの `Requirement` で表す。`none` は条件なし、`all` は列挙した条件をすべて満たすことである。判定は `meetsPlacement`・`meetsPreference` が、条件ごとに `meetsCondition` を呼んで行う。

| 種類 | 引数 | 判定 | 使う所 |
| --- | --- | --- | --- |
| `withinStation` | `distance` | どちらかの駅から縦横の歩数が N 以下(2.10) | 立地条件・好み |
| `adjacentToTrait` | `trait` | 隣接する建物にその特性を持つものがある | 立地条件・好み |
| `adjacentToTerrain` | `terrain` | 隣接する区画にその地形(川・史跡)がある。橋の架かった区画も川である | 立地条件・好み |
| `onTerrain` | `terrain` | その区画の地形が丘である | 立地条件・好み |
| `adjacentRoadsAtLeast` | `count` | 隣接する道・橋が N 個以上。駅までのつながりは問わない(3.5.5) | 立地条件 |
| `notAdjacentToCategory` | `category` | 隣接する区画にその系統の建物がない(3.5.5) | 立地条件 |
| `categoryWithin` | `category`・`distance`・`count` | N 区画以内(自分の区画を除く)にその系統の建物が M 個以上 | 好み |
| `noTraitWithin` | `trait`・`distance` | N 区画以内にその特性を持つ建物がない | 好み |
| `residentsWithin` | `distance`・`count` | N 区画以内の住宅にいる住民が M 人以上。持ち主を問わない(3.6.4) | 好み |
| `buildingHasTrait` | `trait` | 入る建物がその特性を持つ | 好み |
| `buildingIsCategory` | `category` | 入る建物がその系統である | 好み |

特性は `traitsOf` で求める。丘の上の住宅は眺望を持つものとして扱う(3.2.3)。この扱いは、特性を参照するすべての種類に効く。史跡は建物ではないので、緑の特性を持つ建物として数えない(3.2.4)。

判定に使う街(`model`)は、描くときは重ね図、着工ではその時点の街、入居ではその時点の街である(3.5.5、3.6.4、9.2.2)。建った後や入居した後に条件が崩れても、建物も入居者も残る(3.5.5、3.6.5)。

## 公募の判定(`contracts.ts`)

`evaluateContract(state, model, seat, condition)` が `{ ok, detail }` を返す。`detail` は、いまの数と必要な数を示す文で、`contractStatus` と `explain` が使う。判定の約束は次のとおりである。

- 「Nつ持つ」は N 以上と読む(R-021)。「持つ」は街に建っていることで、入居者の有無を問わない(3.7.3)。
- 道と橋の持ち主は、着工でそれを置いたプレイヤーである(R-022)。橋は道として数える(3.4.2)。
- 「建物」は建物カードで建てたものだけで、道・橋・駅を含まない(R-020)。
- 四方の4区画を求める条件は、盤面の外周では成立しない(R-017)。

| キー | 関数の判定 |
| --- | --- |
| `residential_district` | 自分の住宅の数 ≥ `count` |
| `park_city` | 自分の公共の建物の数 ≥ `count` |
| `commerce_industry` | 自分の店の数 ≥ `count` かつ 自分の工場の数 ≥ `count` |
| `industrial_park` | 隣接する自分の工場の組(順序なし)の数 ≥ `count` |
| `row_houses` | 同じ行か列で連続する自分の住宅の最長 ≥ `length` |
| `avenue` | 同じ行か列で連続する自分の道・橋の最長 ≥ `length` |
| `crossroads` | 四方がすべて道・橋(持ち主を問わない)である自分の道・橋の数 ≥ `count` |
| `plaza` | 四方がすべて建物(持ち主を問わない)である自分の公共の建物の数 ≥ `count` |
| `green_residential` | 緑の特性を持つ建物か史跡に隣接する自分の住宅の数 ≥ `count` |
| `work_near_home` | 自分の工場1つあたりの、`distance` 区画以内の自分の住宅の数の最大 ≥ `count` |
| `mixed_block` | 自分の住宅・店・工場・公共の建物を1つずつ含み、隣接で連結な4区画がある |
| `station_shops` | どちらかの駅から `distance` 区画以内の自分の店の数 ≥ `count` |
| `station_factories` | どちらかの駅から `distance` 区画以内の自分の工場の数 ≥ `count` |
| `two_gateways` | 各駅について、`distance` 区画以内の自分の建物の数 ≥ `count`(R-023) |
| `east_west_link` | 一方の駅に隣接する道から道だけをたどってもう一方の駅に隣接する道に届き(3.7.5)、自分の道・橋の数 ≥ `roads` |
| `bridges` | 自分の橋の数 ≥ `count` |
| `both_banks` | 各岸について、自分の建物の数 ≥ `count` |
| `riverside_parks` | 川に隣接する自分の公共の建物の数 ≥ `count` |
| `hilltop_town` | 丘の上の自分の住宅の数 ≥ `count` |
| `temple_town` | 史跡に隣接する自分の店の数 ≥ `count` |

公募の行動は、描くときは重ね図の全体(設計中の建物を含む)で、着工ではその時点の街で判定する(6.4.2、8.4.1)。重ね図の中では、公募の項目はその位置までの重ね図で判定し、街を変えない。

## 得点の補正(`scoring.ts`)

住宅の補正(11.3)は、入居者のいる住宅ごとに、隣接する緑の建物と史跡の数、丘の上なら1を足し、隣接する公害の建物の数を引く。補正後の得点を0で止め、`houseBonus` には補正後の得点とカードの得点の差を入れる(負になりうる)。

## テストの固定データ

- `tests/fixtures/data/index.ts` — 第2段階の条件のないデータ(長屋・アパート・商店・町工場・公園、学生・雑貨屋・町工場主)。
- `tests/fixtures/data/full.ts` — 第3段階の時点の `src/data/` の写し。`src/data/` を調整しても変わらない。
- `npm run test:live` — いまの `src/data/` で乱択プレイアウトを流す検査。CI では走らせるが、失敗しても公開を止めない。

## v0.2〜v0.7 の規則の切り替え

v0.2・v0.3 で足した規則は、データで切り替える(decisions.md I-025・I-027)。テストの固定データは v0.1 の値(無効)である。

| データ | 規則 | 実装 |
| --- | --- | --- |
| `noBuildingsNextToStation` | 駅に隣接する区画には建物を建てられない(3.2.1、6.3.2、8.6.2) | `rules.ts` の `buildingFailure` が理由 `near_station` を返す |
| `rotateOrderEachRound` | 収入フェイズの始めに、受付順の先頭を最後尾へ移す(5.3.0、10.6) | `engine.ts` の `endConstruction`。出来事 `moved_to_back` を出す |
| `roadsConnectThroughBuildings` | 道は建物に隣接する区画にも敷ける(7.2) | `rules.ts` の `roadFailure` |
| `evictOnlyForBuildings` | 立ち退きは建物の行動でだけ選べる(8.7.0) | `rules.ts` の `conflictMeans` |
| `roadPointsMaxPerRoad` | 道・橋1つあたりの得点の上限(11.4)。0 なら上限なし | `scoring.ts` |
| `evictOnlyEmpty` | 入居者のいる建物は立ち退かせられない(8.7.0) | `rules.ts` の `conflictMeans` |
| `roadPointsOwnBuildingsOnly` | 道の得点は自分の建物だけを数える(11.4) | `scoring.ts` |
| `redesignMaxDistance` | 設計変更の行き先は、もとの区画からこの区画数以内(8.6.2)。0 なら制限しない | `rules.ts` の `redesignCells` |
| `moneyPointsMax` | 資金の得点の上限(11.6)。0 なら上限なし | `scoring.ts` |
| `builderIntakeNewOnly` | 着工したプレイヤーの入居(9.2)で迎えられるのは、今回の着工で建てた建物だけ | `engine.ts` の `advance`(`BuildProgress.startOrder` と、建物の `order` を比べる) |
| `extraActionCost` | 設計フェイズに、この額の資金で行動力を1増やせる(6.7。1ラウンドに1回)。0 ならできない | `engine.ts`。選択肢 `buy`、出来事 `design_buy` |
