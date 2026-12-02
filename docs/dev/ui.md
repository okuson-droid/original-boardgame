# 画面の約束事

画面の設計は `ui_design.md`、見た目は `styleguide.md`、用語は `theme.md` が正である。ここには実装の約束事と、環境の落とし穴を書く。

## 構成

| ファイル | 役割 |
| --- | --- |
| `src/ui/session.ts` | 手の列と局面の列(取り消し・手番の最初に戻る・やり直し)、画面の持ち主、交代の幕。React から切り離した純粋関数 |
| `src/ui/gestures.ts` | 合法手と所作の対応表。`targetOf` の戻り値だけを見る |
| `src/ui/confirm.ts` | 選ぶ前の確認(取り消せない手・注意・機会を逃す手) |
| `src/ui/settings.ts` | 設定(localStorage)と URL の指定(`#seed=`・`#speed=`) |
| `src/ui/storage.ts` | 進行中の対局の保存(`SavedGame`。記録は `ReplayRecord`) |
| `src/ui/GameView.tsx` | 対局の画面。AI の手と自動の回答もここで打つ |
| `src/ui/BoardView.tsx` | 盤面(SVG)。拡大・移動 |
| `src/ui/Band.tsx`・`Plaques.tsx`・`Panels.tsx`・`Lobby.tsx` | 帯・札・欄・ロビー |
| `src/ui/Tooltip.tsx` | 吹き出し(`data-tip`)。画面に1つだけ |
| `src/ui/Magnifier.tsx` | 拡大の窓(幕を掛けない) |
| `src/ui/Reference.tsx`・`reference.ts` | 早見表・一覧・建った順。文はデータから組み立てる |
| `src/ui/clock.ts` | 思考時間と設計フェイズの制限時間(画面だけの値。時刻は呼び出し側が渡す) |
| `src/ui/sound.ts` | 手番の音(Web Audio) |
| `src/ui/replay.ts` | 記録の読み込み(`parseRecord`)と再生の索引(20手ごとの局面)。純粋関数 |
| `src/ui/ReplayView.tsx` | 再生の画面 |
| `src/ui/files.ts` | 記録のファイルの書き出し |
| `src/ui/assets/icons/*.svg`・`icons.tsx` | 図案(styleguide.md 4・6章)。SVG ファイルを読んで `currentColor` で描く。見本は `#icons` |
| `src/ui/IconGallery.tsx` | アイコンの見本のページ |

## 守ること

- 状態は `session.ts` の関数でだけ変える。判定は `src/game/`(合法手・`queries.ts`・`explain`・`labelOf`・`history.ts`)に任せる。
- 局面は `viewFor(state, viewer)` と、画面の持ち主について安全な問い合わせだけで描く。他の席の手札・図面・設計中の建物を DOM に持たせない。カードの個体 ID を DOM に出すのは、画面の持ち主の手札(`data-hand-card` と持ち上げの `data-target`)だけにする。
- 属性: ゲームを進める要素に `data-target`(選択肢 ID、`lift:card:<ID>`・`lift:tenant:<ID>`・`confirm`・`reveal`)、進めない要素に `data-ui`、手札に `data-hand-card` と `data-owner` を付ける。区画には `data-cell`(区画の名前)も付ける。
- 帯のボタンは決まった枠(決定4つ・取り消し3つ)に置き、使わない枠は `visibility: hidden` で場所を残す。
- 画面に出す文は「です・ます調」にする(コードのコメントと文書は「である調」)。
- 早見表などの説明の数値は `src/data/` から組み立てる。画面だけが使う数値(制限時間など)は `src/data/screen.ts` に置き、`GameData` には入れない。
- 吹き出しを出す要素には `data-tip` を付ける。長押しで吹き出しを出した後の押下は手にしない(`Tooltip.tsx`)。

## 検査

- 単体テスト: `tests/ui/`(固定データ)。
- 受け入れ検査: `npm run e2e`。`e2e/autoplay.spec.ts`(自動対戦)・`e2e/reference.spec.ts`(参照の機能)・`e2e/replay.spec.ts`(記録の再生。いまのデータで AI どうしの記録を作り、試遊 pt8 の版の違う記録も読む)。`#seed=<数>&speed=none&e2e` で開く。`#e2e` のときだけ `window.__bunkiE2E()` が、画面の持ち主と、他の席の非公開のカードの個体 ID を返す(DOM への漏れの検査に使う)。
- 自動対戦は `data-target` の要素だけを押し、取り消し(`data-ui`)を押さない。持ち上げたら光る区画を押し、触れる端末のレイアウトでは続けて帯の「決定」を押す。

## 環境の落とし穴

- `@playwright/test` は 1.63.0 に固定している。開発環境(Claude Code のクラウド)に入っているブラウザがこの版のためである。版を上げると、その環境ではブラウザが見つからなくなる。CI では `npx playwright install --with-deps chromium` で入れる。
- `npm run e2e` は既に動いている `vite preview`(ポート 4173)を使い回す(CI 以外)。古いビルドを見ないよう、画面を変えたら止めてから流す。
- 盤面の拡大の操作は `touch-action: none` の SVG で受ける。区画の押下は、移動の操作の後には無視する。

## 素材

- 図案を足すときは `src/ui/assets/icons/<識別子>.svg` を置く(viewBox 0 0 24 24、path だけ、色は書かない。塗る図案は `data-fill="true"`)。識別子は `src/data` のキーに合わせる。`#icons` の見本と `tests/ui/icons.test.ts` で確かめる。
- 配色と書体は `src/ui/styles.css` の `:root` の変数だけで変える(styleguide.md 2・3章)。
