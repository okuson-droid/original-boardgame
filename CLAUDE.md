# 分岐と合流(仮題)

街づくりを題材にした3〜4人用の対戦ボードゲームのデジタル版である。各プレイヤーが非公開の図面に行動を描き溜め、着工したときに公開の街へ順に実行する。

## 正の文書

- `rules.md` — ルール。実装はこの文書の版に準拠する。現在の版は v0.8 である。
- `claude/tuning_log.md` — バランス調整の記録(問題・仮説・変更点・検証・採否と理由)。
- `decisions.md` — 設計判断の記録と現在の段階。
- `docs/instructions/` — 段階ごとの指示書。作業はこの指示書の範囲だけを行う。
- `ui_design.md` — 画面の設計(確定版)。画面の作業はこの文書の範囲だけを行う。
- `styleguide.md`・`theme.md` — 見た目の様式と、世界観・用語集(確定版)。

## 構成

- `src/game/` — ゲームロジック。純粋関数のみ。`src/ui/`・`src/net/`・`tools/` を import しない。
- `src/data/` — カード・入居者・公募・調整用の数値(型付き)。
- `src/ui/` — 画面(ローカル。席ごとに人/AI)。1枚の HTML にまとめ、GitHub Pages で公開する。
- `src/ai/` — 打ち手(AI)。画面と `sim/` が使う。`src/game/` と `src/data/` だけに依存する。
- `src/net/` — オンライン同期(未着手)。
- `tests/` — 単体テストと性質テスト(Vitest)。
- `e2e/` — 受け入れ検査(Playwright)。3つのレイアウトで自動対戦を流す。
- `tools/play/` — 対話プレイ用のコマンド。AI が1手ずつ打つ。`src/game/` と `src/data/` だけに依存する。
- `docs/dev/` — 領域ごとの約束事。
- `docs/playtest/` — 対局の記録と所見、打ち手に渡す説明。
- `sim/` — バランスのシミュレーション(打ち手・実験・レポート)。`src/game/` の純粋関数だけを使う。
- `reference/python-sim/` — 2人検証版の Python シミュレータ。参考資料であり、ルールの根拠にしない。

## コマンド

- `npm run typecheck` — 型検査。
- `npm test` — 単体テストと性質テスト。
- `npm run build` — ビルド(`dist/index.html` の1枚)。
- `npm run e2e` — 受け入れ検査。ビルドして `vite preview` で開き、3つのレイアウトで自動対戦を流す。
- `npm run test:live` — いまの `src/data/` で乱択プレイアウトを流す検査。CI では失敗しても止めない。
- `npm run play -- <コマンド>` — 対話プレイ。`npm run play -- --help` で一覧を出す。約束事は `docs/dev/play-cli.md` にある。
- `npm run play:measure` — 対話プレイの `show` の出力の量を数える。

## 守ること

- ルールは `rules.md` が正である。合法手・得点・勝敗に関わる点が `rules.md` に書かれていなければ、推測で補わず、作業を止めて未定義箇所を報告する。
- 数値とカードの内容はコードに直接書かず、`src/data/` から読む。
- 乱数は `GameState` に状態を持つシード付きの擬似乱数だけを使う。`Math.random()` と現在時刻を使わない。
- `GameState` は JSON に直列化できる形に保つ。`applyMove` は引数の state を変更しない。
- 選択肢 ID の付け方と乱数の消費順は、対局の記録の互換性に関わる。変える場合は理由を `decisions.md` に書く。
- 他の席の非公開情報(手札・図面・設計中の建物・着工の宣言)を、その席以外の出力に出さない。
- `main` は型検査・テスト・ビルドが通る状態を保つ。作業は指示書のブランチで行い、1つのブランチに複数の段階を混ぜない。
- コードのコメントと文書は日本語の「である調」で書く。
- 指示書にないライブラリを足す場合は、先に理由を示して承認を得る。

## 作業ごとに読む文書

- ゲームロジック: `rules.md`、`docs/dev/game-logic.md`
- 盤面の生成: `rules.md` 3.3、`docs/dev/board-generation.md`
- 対話プレイのコマンド: `docs/dev/play-cli.md`、`docs/dev/game-logic.md`
- 画面: `ui_design.md`、`styleguide.md`、`docs/dev/ui.md`
- AI として対局する: `docs/playtest/player-guide.md` だけを読む。対局の記録ファイルと `src/` を直接読まない。

## 既知の制約

- 画面は第4段階の後半(4b-1〜4b-3)まで。オンライン対戦とチュートリアルは未実装である。
- ルールには既知の問題がある(`rules.md` 付録A)。バランス調整は `claude/tuning_log.md` に記録して進める(decisions.md D-004)。
