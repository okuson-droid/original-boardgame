// ref コマンド: データと早見表である。内容は src/data/ から作る。
import type { GameData } from '../../src/data';
import { BOARD_LEGEND } from './render';
import { cardSummary, tenantSummary } from './text';

const TOPICS = {
  card: ['カード', 'card', 'cards'],
  tenant: ['入居者', 'tenant', 'tenants'],
  contract: ['公募', 'contract', 'contracts'],
  numbers: ['数値', 'numbers', 'number'],
  terrain: ['地形', 'terrain', 'board'],
} as const;

const topicOf = (word: string | undefined): keyof typeof TOPICS | null => {
  for (const [key, words] of Object.entries(TOPICS)) if ((words as readonly string[]).includes(word ?? '')) return key as keyof typeof TOPICS;
  return null;
};

const matches = (filter: string | undefined, ...fields: string[]) => filter === undefined || fields.some((f) => f.includes(filter));

export const refText = (data: GameData, topicWord: string | undefined, filter: string | undefined): string => {
  const topic = topicOf(topicWord);
  const c = data.constants;
  switch (topic) {
    case 'card':
      return [
        `建物カード(山札 ${data.cards.reduce((a, d) => a + d.copies, 0)}枚。個体IDは <キー>#<番号>):`,
        ...data.cards.filter((d) => matches(filter, d.key, d.name)).map((d) => `  ${d.key} ${cardSummary(d)} 枚数${d.copies}`),
      ].join('\n');
    case 'tenant':
      return [
        `入居者(山 ${data.tenants.reduce((a, d) => a + d.copies, 0)}人):`,
        ...data.tenants.filter((d) => matches(filter, d.key, d.name)).map((d) => `  ${d.key} ${tenantSummary(d)} 枚数${d.copies}`),
      ].join('\n');
    case 'contract':
      return [
        `公募(山 ${data.contracts.length}件、1対局で ${c.contractsPerGame}件を使う。1件 ${c.contractPoints}点。「Nつ持つ」は N 以上):`,
        ...data.contracts.filter((d) => matches(filter, d.key, d.name)).map((d) => `  ${d.key} ${d.name}: ${d.text}`),
      ].join('\n');
    case 'numbers':
      return [
        '調整用の数値(rules.md 13章):',
        `  人数 ${c.playerCount.min}〜${c.playerCount.max}・ラウンド数 ${c.rounds}・1ラウンドの行動力 ${c.actionPointsPerRound}・着工の宣言の行動力 ${c.declareActionCost}`,
        `  最初の資金 ${c.startingMoney}・基本収入 ${c.baseIncome}・最初の手札 ${c.startingHandSize}・建物が建つたびに引く枚数 ${c.drawPerBuilding}`,
        `  毎ラウンドに来る入居者 人数×${c.tenantsPerRoundPerPlayer}・募集の上限 人数×${c.recruitLimitPerPlayer}・予告が見えるラウンド数 ${c.previewRounds}`,
        `  公募 1対局 ${c.contractsPerGame}件(開始時 ${c.contractsOpenAtStart}、第${c.contractRevealRounds.min}〜第${c.contractRevealRounds.max}ラウンドの収入フェイズに ${c.contractsRevealedPerRound}件ずつ)・得点 ${c.contractPoints}`,
        `  道の費用 ${c.roadCost}・橋の費用 ${c.bridgeCost}・丘の割増 ${c.hillSurcharge}・設計変更の追加費用 ${c.redesignSurcharge}・立ち退き料の上乗せ ${c.evictionPremium}(カードの費用に足す。丘の割増は含めない)`,
        `  資金 ${c.moneyPerPoint} につき1点(端数は切り捨て)${c.moneyPointsMax > 0 ? `。資金の得点は ${c.moneyPointsMax} 点まで` : ''}`,
        `  設計変更の行き先: ${c.redesignMaxDistance > 0 ? `もとの区画から ${c.redesignMaxDistance} 区画以内` : '制限なし'}・道1つの得点の上限 ${c.roadPointsMaxPerRoad > 0 ? c.roadPointsMaxPerRoad : 'なし'}`,
        `  行動力を増やす費用: ${c.extraActionCost > 0 ? `資金 ${c.extraActionCost}(1ラウンドに1回)` : 'できない'}・着工の直後の入居: ${c.builderIntakeNewOnly ? '今回建てた建物だけ' : '自分の空きのどれでも'}`,
        `  駅に隣接する区画の建物: ${c.noBuildingsNextToStation ? '建てられない' : '建てられる'}・収入フェイズの始めの受付順の入れ替え: ${c.rotateOrderEachRound ? '先頭を最後尾へ' : 'なし'}`,
        `  盤面の一辺 3人で${c.boardSize[3]}・4人で${c.boardSize[4]}・丘 ${c.hillCells.min}〜${c.hillCells.max}区画・史跡 3人で${c.monumentCells[3]}・4人で${c.monumentCells[4]}・駅どうしの最小距離 ${c.minStationDistance}`,
      ].join('\n');
    case 'terrain':
      return [
        BOARD_LEGEND,
        '',
        '地形の効果:',
        `  駅 @: 何も置けない。道と建物は駅に隣接するか、駅までつながった道に隣接する区画にしか置けない。${c.noBuildingsNextToStation ? 'ただし、駅に隣接する区画には建物を建てられない(道と橋は置ける)。' : ''}`,
        `  川 ~: 置けるのは橋(川の区画に敷く道。費用 ${c.bridgeCost})だけ。橋は道として数える。`,
        `  丘 ^: 道も建物も費用が ${c.hillSurcharge} 増える。丘の上の住宅は眺望を持つものとして扱い、入居者がいれば得点が1増える。`,
        '  史跡 *: 何も置けない。隣接する住宅(入居者あり)の得点を1上げる。緑の特性を持つ建物としては数えない。',
        '距離: 「N区画以内」は縦横の歩数で、地形や建物を無視し、自分の区画を含まない。「隣接」は縦横だけ。',
      ].join('\n');
    default:
      return 'ref <カード|入居者|公募|数値|地形> [名前の一部] で引く(英語の card・tenant・contract・numbers・terrain も使える)';
  }
};
