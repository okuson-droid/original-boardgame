// 個人の場・街の情報・公募・ログ・安全網の欄である。画面の持ち主の情報だけを出す。
import { useState } from 'react';
import type { GameData } from '../data';
import {
  CATEGORY_NAME,
  TENANT_TYPE_NAME,
  TRAIT_NAME,
  cardDef,
  cardSummary,
  cellName,
  contractDef,
  contractStatus,
  fitCells,
  labelOf,
  overlay,
  planCost,
  scoreNow,
  tenantDef,
  tenantSummary,
  type GameState,
  type PlayerView,
} from '../game';
import { CategoryBadge, Icon, SeatMark, ZoomIcon } from './assets/icons';
import { gestureOf, liftKey, sameLift, type Lift } from './gestures';
import type { GameSetup } from './session';

type Common = {
  readonly state: GameState;
  readonly view: PlayerView;
  readonly data: GameData;
  readonly setup: GameSetup;
  readonly options: readonly string[];
  readonly lift: Lift | null;
  readonly liftable: readonly Lift[];
  readonly onLift: (lift: Lift) => void;
  readonly onChoose: (option: string) => void;
  readonly onEnlarge: (target: Enlarged) => void;
};

/** 拡大して見る物。 */
export type Enlarged = { readonly kind: 'card' | 'tenant' | 'contract'; readonly id: string };

const EnlargeButton = ({ onClick, name }: { readonly onClick: () => void; readonly name: string }) => (
  <button type="button" className="enlarge" data-ui="enlarge" aria-label={`${name}を拡大`} onClick={onClick}>
    <ZoomIcon />
  </button>
);

const nameOf = (setup: GameSetup, seat: number) => setup.seats[seat]?.name ?? `席${seat}`;

/** 支払い(四角の枠と硬貨)・獲得(丸の塗り)・得点(星)・行動数(ひし形)の記法(styleguide.md 4章)。 */
export const Cost = ({ value, title }: { readonly value: number; readonly title: string }) => (
  <span className="gram cost num" data-tip={title} aria-label={title}>
    <Icon name="money" size={14} />
    {value}
  </span>
);

export const Points = ({ value, title }: { readonly value: number; readonly title: string }) => (
  <span className="gram points num" data-tip={title} aria-label={title}>
    <Icon name="points" size={14} />
    {value}
  </span>
);

export const Rent = ({ value }: { readonly value: number }) => (
  <span className="gram rent num" data-tip={`家賃 ${value}(毎ラウンドの収入)`} aria-label={`家賃 ${value}`}>
    <Icon name="income" size={14} />
    <Icon name="money" size={14} />
    {value}
  </span>
);

export const Actions = ({ count, done = 0 }: { readonly count: number; readonly done?: number }) => (
  <span className="gram actions" data-tip={`行動数 ${count}(描くのに要る行動力)`} aria-label={`行動数 ${count}`}>
    {Array.from({ length: count }, (_, i) => (
      <Icon key={i} name="action" size={12} className={i < done ? 'filled' : ''} />
    ))}
  </span>
);

export const CardFace = ({ data, cardId }: { readonly data: GameData; readonly cardId: string }) => {
  const def = cardDef(data, cardId);
  return (
    <>
      <div className="card-title">
        <CategoryBadge category={def.category} title={CATEGORY_NAME[def.category]} />
        <span>{def.name}</span>
      </div>
      <div className="card-grammar">
        <Cost value={def.cost} title={`費用 ${def.cost}(着工のときに払う)`} />
        <Actions count={def.actions} />
        <Points value={def.points} title={`得点 ${def.points}`} />
        {def.capacity !== null && (
          <span className="gram capacity" data-tip={`受け入れ: ${TENANT_TYPE_NAME[def.capacity.tenantType]}${def.capacity.count}人`} aria-label={`受け入れ ${TENANT_TYPE_NAME[def.capacity.tenantType]}${def.capacity.count}`}>
            {Array.from({ length: def.capacity.count }, (_, i) => (
              <Icon key={i} name={`tenant-${def.capacity?.tenantType ?? 'resident'}`} size={14} />
            ))}
          </span>
        )}
        {def.traits.map((t) => (
          <span key={t} className="gram trait" data-tip={`特性: ${TRAIT_NAME[t]}`} aria-label={`特性 ${TRAIT_NAME[t]}`}>
            <Icon name={`trait-${t}`} size={14} />
          </span>
        ))}
      </div>
      <div className="card-text">[立地] {def.placement.text}</div>
    </>
  );
};

/** 項目(図面・設計中)に当たる手のボタン。 */
const ItemButtons = ({ state, options, itemId, onChoose }: Pick<Common, 'state' | 'options' | 'onChoose'> & { readonly itemId: string }) => (
  <span className="item-buttons">
    {options
      .filter((o) => {
        const g = gestureOf(state, o);
        return g?.kind === 'item' && g.itemId === itemId;
      })
      .map((o) => (
        <button key={o} type="button" className="small" data-target={o} title={labelOf(state, o)} onClick={() => onChoose(o)}>
          {o.startsWith('work:') ? '設計を進める' : '取り消す'}
        </button>
      ))}
  </span>
);

export const MyPanel = ({ state, view, data, options, lift, liftable, onLift, onChoose, onEnlarge }: Common) => {
  const self = view.self;
  const me = view.players[view.viewer];
  if (self === null || me === undefined) return <p className="muted">観戦中です。手札と図面は表示しません。</p>;
  const score = scoreNow(state, view.viewer);
  const entries = overlay(state, view.viewer);
  const cost = planCost(state, view.viewer);
  const size = view.board.size;
  return (
    <div className="my-panel">
      <div className="num">
        資金 <strong>{me.money}</strong>・行動力 <strong>{self.ap}</strong>・着工の宣言 {self.declared ? 'あり' : 'なし'}
      </div>
      <div className="muted num">
        図面の費用の合計 {cost}
        {cost > me.money && <span className="bad">(資金が足りません)</span>}
      </div>
      <div className="muted num">
        いま終わった場合: 建物{score.buildings}+住宅{score.houseBonus}+道{score.roads}+公募{score.contracts}+資金{score.money} = {score.total}点
      </div>
      <h3>手札({self.hand.length}枚)</h3>
      <div className="hand">
        {self.hand.map((id) => {
          const l: Lift = { type: 'card', id };
          const can = liftable.some((x) => sameLift(x, l));
          return (
            <div key={id} className="hand-slot">
              <button
                type="button"
                className={`hand-card ${can ? 'can' : ''} ${sameLift(lift, l) ? 'lifted' : ''}`}
                data-hand-card={id}
                data-owner={view.viewer}
                data-target={can ? liftKey(l) : undefined}
                data-ui={can ? undefined : 'card'}
                data-tip={cardSummary(cardDef(data, id))}
                onClick={() => can && onLift(l)}
              >
                <CardFace data={data} cardId={id} />
              </button>
              <EnlargeButton name={cardDef(data, id).name} onClick={() => onEnlarge({ kind: 'card', id })} />
              {options.includes(`swap:${id}`) && (
                <button type="button" className="small swap" data-target={`swap:${id}`} title={labelOf(state, `swap:${id}`)} onClick={() => onChoose(`swap:${id}`)}>
                  入れ替える
                </button>
              )}
            </div>
          );
        })}
      </div>
      <h3>図面({self.plan.length}件。上から順に実行します)</h3>
      {self.plan.length === 0 && <p className="muted">なし</p>}
      <ol className="plan-list">
        {self.plan.map((item) => {
          const entry = entries.find((e) => e.itemId === item.id);
          const body =
            item.kind === 'road'
              ? `${cellName(item.cell, size)} に${view.board.terrain[item.cell] === 'river' ? '橋' : '道'}`
              : item.kind === 'building'
                ? `${cardDef(data, item.cardId).name} を ${cellName(item.cell, size)} に`
                : `公募「${contractDef(data, item.key).name}」`;
          return (
            <li key={item.id}>
              {body}
              {entry !== undefined && !entry.applied && <span className="bad">(重ね図で飛ばされます)</span>}
              <ItemButtons state={state} options={options} itemId={item.id} onChoose={onChoose} />
            </li>
          );
        })}
      </ol>
      {self.drafts.length > 0 && (
        <>
          <h3>設計中の建物</h3>
          <ul className="plan-list">
            {self.drafts.map((d) => {
              const def = cardDef(data, d.cardId);
              return (
                <li key={d.id}>
                  {def.name} を {cellName(d.cell, size)} に(進み {d.progress}/{def.actions})
                  <ItemButtons state={state} options={options} itemId={d.id} onChoose={onChoose} />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
};

export const TownPanel = ({ state, view, data, setup, lift, liftable, onLift, onEnlarge }: Common) => {
  const limit = view.players.length * data.constants.recruitLimitPerPlayer;
  const leaving = view.round >= data.constants.rounds ? 0 : Math.max(0, view.recruit.length + view.preview.length - limit);
  const size = view.board.size;
  return (
    <div>
      <h3>募集({view.recruit.length}人。古い順)</h3>
      <ul className="tenants">
        {view.recruit.map((id, i) => {
          const def = tenantDef(data, id);
          const l: Lift = { type: 'tenant', id };
          const can = liftable.some((x) => sameLift(x, l));
          const fits = view.viewer < 0 ? [] : fitCells(state, view.viewer, id);
          return (
            <li key={id} className="tenant-slot">
              <button
                type="button"
                className={`tenant ${can ? 'can' : ''} ${sameLift(lift, l) ? 'lifted' : ''}`}
                data-target={can ? liftKey(l) : undefined}
                data-ui={can ? undefined : 'tenant'}
                data-tip={tenantSummary(def)}
                onClick={() => can && onLift(l)}
              >
                <Icon name={`tenant-${def.tenantType}`} size={16} title={TENANT_TYPE_NAME[def.tenantType]} /> <strong>{def.name}</strong> <Rent value={def.rent} /> [好み] {def.preference.text}
                {fits.length > 0 && <span className="good">(迎えられる区画: {fits.map((c) => cellName(c, size)).join(' ')})</span>}
                {i < leaving && <span className="muted">(次の収入フェイズで去る見込み)</span>}
              </button>
              <EnlargeButton name={def.name} onClick={() => onEnlarge({ kind: 'tenant', id })} />
            </li>
          );
        })}
      </ul>
      <h3>予告({view.preview.length}人。次の収入フェイズで募集に入ります)</h3>
      <ul className="tenants">
        {view.preview.map((id) => {
          const def = tenantDef(data, id);
          return (
            <li key={id} className="tenant static" data-tip={tenantSummary(def)}>
              <Icon name={`tenant-${def.tenantType}`} size={16} title={TENANT_TYPE_NAME[def.tenantType]} /> <strong>{def.name}</strong> <Rent value={def.rent} /> [好み] {def.preference.text}
            </li>
          );
        })}
      </ul>
      <p className="muted">
        受付順: {view.order.map((s) => nameOf(setup, s)).join(' → ')}。山札 {view.cardDeckCount}枚・入居者の山 {view.tenantDeckCount}人・伏せてある公募{' '}
        {view.hiddenContractCount}件
      </p>
    </div>
  );
};

export const ContractsPanel = ({ state, view, data, setup, options, onChoose, onEnlarge }: Common) => (
  <ul className="contracts">
    {(view.viewer < 0 ? [] : contractStatus(state, view.viewer)).map((c) => {
      const option = `contract:${c.key}`;
      const can = options.includes(option);
      const status =
        c.owner !== null
          ? c.owner === view.viewer
            ? '取得しました'
            : `達成できません(${nameOf(setup, c.owner)}が取得)`
          : c.satisfied
            ? '重ね図で達成しています'
            : `重ね図では、あと: ${c.detail}`;
      return (
        <li key={c.key} className="contract" data-tip={`${c.name}(${data.constants.contractPoints}点): ${c.text}。${status}`}>
          <div className="contract-head">
            <span>
              <strong>{c.name}</strong>({data.constants.contractPoints}点) {c.text}
            </span>
            <EnlargeButton name={c.name} onClick={() => onEnlarge({ kind: 'contract', id: c.key })} />
          </div>
          <div className="muted">
            {status}
            {c.owner === null && c.othersSatisfying.length > 0 && `・いまの街で満たしている: ${c.othersSatisfying.map((s) => nameOf(setup, s)).join('、')}`}
          </div>
          {can && (
            <button type="button" className="small" data-target={option} title={labelOf(state, option)} onClick={() => onChoose(option)}>
              この公募に応じる(行動力1)
            </button>
          )}
        </li>
      );
    })}
    {view.viewer < 0 &&
      view.openContracts.map((key) => (
        <li key={key} className="contract">
          <strong>{contractDef(data, key).name}</strong> {contractDef(data, key).text}
        </li>
      ))}
  </ul>
);

export type LogLine = { readonly key: string; readonly seat: number | null; readonly text: string; readonly heading: boolean };

/** ログ。行ごとに主体の席の色の帯を付け、席で絞り込める(見出しと、席のない行は常に出す)。 */
export const LogPanel = ({ lines, setup }: { readonly lines: readonly LogLine[]; readonly setup: GameSetup }) => {
  const [only, setOnly] = useState<number | null>(null);
  const shown = only === null ? lines : lines.filter((l) => l.seat === null || l.seat === only);
  return (
    <div>
      <div className="log-filter" role="group" aria-label="ログの絞り込み">
        <button type="button" data-ui="log-all" className={`chip-button ${only === null ? 'on' : ''}`} onClick={() => setOnly(null)}>
          すべて
        </button>
        {setup.seats.map((seat, i) => (
          <button key={i} type="button" data-ui={`log-seat-${i}`} className={`chip-button seat-bg-${i} ${only === i ? 'on' : ''}`} onClick={() => setOnly(only === i ? null : i)}>
            <SeatMark seat={i} size={12} /> {seat.name}
          </button>
        ))}
      </div>
      <div className="log">
        {shown.map((l) => (
          <div key={l.key} className={`log-line ${l.heading ? 'log-heading' : ''} ${l.seat === null ? '' : `log-seat-${l.seat}`}`}>
            {l.seat !== null && <SeatMark seat={l.seat} size={10} />}
            {l.text}
          </div>
        ))}
      </div>
    </div>
  );
};

/** 所作のない合法手(受け入れ検査では0件であること)。 */
export const SafetyNet = ({ state, options, onChoose }: Pick<Common, 'state' | 'options' | 'onChoose'>) => {
  const rest = options.filter((o) => gestureOf(state, o) === null);
  if (rest.length === 0) return null;
  return (
    <div className="safety">
      <h3>その他の手</h3>
      {rest.map((o) => (
        <button key={o} type="button" className="small" data-safety={o} onClick={() => onChoose(o)}>
          {labelOf(state, o)}
        </button>
      ))}
    </div>
  );
};
