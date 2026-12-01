// 早見表と一覧の中身を、データから組み立てる純粋関数である。調整でデータが変わっても、文の数値が食い違わないようにする。
import type { CardDef, Category, ContractDef, GameData, TenantDef, TenantType } from '../data';
import { CATEGORY_NAME, TENANT_TYPE_NAME, TRAIT_NAME } from '../game';

export type RefRow = { readonly label: string; readonly value: string };
export type RefSection = { readonly title: string; readonly rows: readonly RefRow[] };

/** 早見表(ui_design.md 4.4)。条項番号を添える。 */
export const quickReference = (data: GameData): RefSection[] => {
  const c = data.constants;
  const cap = (n: number, unit: string) => (n > 0 ? `${n}${unit}まで` : '上限なし');
  return [
    {
      title: '費用(着工のときに払う)',
      rows: [
        { label: '道', value: `${c.roadCost}(3.4)` },
        { label: '橋(川の区画の道)', value: `${c.bridgeCost}(3.4)` },
        { label: '丘の区画の割増', value: `+${c.hillSurcharge}(3.2)` },
        { label: '設計変更の追加', value: `+${c.redesignSurcharge}(8.6)。行き先は${c.redesignMaxDistance > 0 ? `もとの区画から${c.redesignMaxDistance}区画以内` : '制限なし'}` },
        { label: '立ち退き料', value: `撤去する建物の費用+${c.evictionPremium}を持ち主へ(8.7)` },
        { label: '行動力を増やす', value: c.extraActionCost > 0 ? `資金${c.extraActionCost}で+1。1ラウンドに1回(6.7)` : 'なし' },
      ],
    },
    {
      title: '行動力と収入',
      rows: [
        { label: '1ラウンドの行動力', value: `${c.actionPointsPerRound}。持ち越せない(5.1.2)` },
        { label: '着工の宣言', value: `行動力${c.declareActionCost}(6.5)` },
        { label: '収入', value: `基本${c.baseIncome}+自分の建物の入居者の家賃(5.3.1)` },
        { label: '最初の資金・手札', value: `資金${c.startingMoney}・${c.startingHandSize}枚(4章)` },
        { label: '建物が建つと', value: `カードを${c.drawPerBuilding}枚引く` },
      ],
    },
    {
      title: '得点(11章)',
      rows: [
        { label: '建物', value: '入居者のいる建物と公共の建物は、カードの得点(11.2)' },
        { label: '住宅の補正', value: '入居者のいる住宅は、隣の緑の建物・史跡と丘の上で+1ずつ、隣の公害の建物で−1ずつ(11.3)' },
        {
          label: '道・橋',
          value: `1つごとに、隣の${c.roadPointsOwnBuildingsOnly ? '自分の' : ''}建物1つにつき1点。${cap(c.roadPointsMaxPerRoad, '点')}(11.4)`,
        },
        { label: '公募', value: `1件${c.contractPoints}点(11.5)` },
        { label: '資金', value: `${c.moneyPerPoint}につき1点。${cap(c.moneyPointsMax, '点')}(11.6)` },
        { label: '同点', value: '資金の多い人、それも同じなら終了時の受付順が前の人(11.7)' },
      ],
    },
    {
      title: 'ラウンドの流れ(5章)',
      rows: [
        { label: '設計フェイズ', value: '全員が図面に行動を描く。着工したい人は宣言する' },
        { label: '着工フェイズ', value: '宣言した人を受付順に処理する(着工 → 新しい建物への入居 → 受付順の最後尾へ)。最後に空きへの入居' },
        { label: '収入フェイズ', value: `受付順の先頭を最後尾へ。収入。予告が募集へ(上限は人数の${c.recruitLimitPerPlayer}倍)。新しい予告` },
        { label: '終了', value: `第${c.rounds}ラウンドの着工フェイズで終わる` },
      ],
    },
  ];
};

/** 図案と記号の意味(早見表に添える)。 */
export const LEGEND: readonly RefRow[] = [
  { label: '建物', value: '持ち主の色の四角に系統の図案。下の丸は入居者(白が入居、枠だけが空き)' },
  { label: '道・橋', value: '持ち主の色の線。隣の道・橋・駅へつながる向きに伸びる。橋は欄干つき' },
  { label: '点線の枠', value: '自分の図面(数字は実行の順番)。細かい点線は設計中の建物(進み/行動数)' },
  { label: '赤い「!」', value: '自分の図面の行動が、重ね図で飛ばされる区画' },
  { label: '黄色の枠', value: 'いま押せる区画' },
  { label: '地形', value: '波線は川、山の線は丘、鳥居は史跡、電車は駅' },
];

export type CatalogKind = 'cards' | 'tenants' | 'contracts';

const match = (query: string, ...texts: string[]) => {
  const q = query.trim();
  return q === '' || texts.some((t) => t.includes(q));
};

export const filterCards = (data: GameData, query: string, category: Category | 'all'): CardDef[] =>
  data.cards.filter(
    (c) =>
      (category === 'all' || c.category === category) &&
      match(query, c.name, c.placement.text, CATEGORY_NAME[c.category], ...c.traits.map((t) => TRAIT_NAME[t])),
  );

export const filterTenants = (data: GameData, query: string, type: TenantType | 'all'): TenantDef[] =>
  data.tenants.filter((t) => (type === 'all' || t.tenantType === type) && match(query, t.name, t.preference.text, TENANT_TYPE_NAME[t.tenantType]));

export const filterContracts = (data: GameData, query: string): ContractDef[] => data.contracts.filter((c) => match(query, c.name, c.text));
