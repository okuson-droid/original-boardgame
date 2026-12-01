// 早見表・一覧・建った順の窓である(ui_design.md 4.4)。ロビーと対局中から開ける。
import { useState } from 'react';
import type { Category, GameData, TenantType } from '../data';
import { CATEGORY_NAME, TENANT_TYPE_NAME, TRAIT_NAME, cardDef, cellName, type GameState } from '../game';
import { CategoryBadge } from './assets/icons';
import { filterCards, filterContracts, filterTenants, LEGEND, quickReference } from './reference';

type Tab = 'quick' | 'cards' | 'tenants' | 'contracts' | 'history';

const TAB_NAME: Readonly<Record<Tab, string>> = { quick: '早見表', cards: '建物', tenants: '入居者', contracts: '公募', history: '建った順' };

type Props = {
  readonly data: GameData;
  /** 対局中なら局面(建った順を出す)。ロビーでは null。 */
  readonly state: GameState | null;
  readonly seatName: (seat: number) => string;
  readonly onClose: () => void;
};

export const ReferenceDialog = ({ data, state, seatName, onClose }: Props) => {
  const [tab, setTab] = useState<Tab>('quick');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [tenantType, setTenantType] = useState<TenantType | 'all'>('all');
  const tabs = (Object.keys(TAB_NAME) as Tab[]).filter((t) => t !== 'history' || state !== null);
  const searchable = tab === 'cards' || tab === 'tenants' || tab === 'contracts';

  return (
    <div className="dialog-back" role="dialog" aria-modal="true" aria-label="早見表と一覧">
      <div className="dialog">
        <div className="dialog-head">
          <nav className="tabs">
            {tabs.map((t) => (
              <button key={t} type="button" data-ui={`ref-${t}`} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
                {TAB_NAME[t]}
              </button>
            ))}
          </nav>
          <button type="button" className="small" data-ui="ref-close" onClick={onClose}>
            閉じる
          </button>
        </div>
        {searchable && (
          <div className="dialog-filter">
            <input data-ui="ref-search" placeholder="名前や文で探す" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="検索" />
            {tab === 'cards' && (
              <select data-ui="ref-category" value={category} onChange={(e) => setCategory(e.target.value as Category | 'all')} aria-label="系統">
                <option value="all">すべての系統</option>
                {(Object.keys(CATEGORY_NAME) as Category[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_NAME[c]}
                  </option>
                ))}
              </select>
            )}
            {tab === 'tenants' && (
              <select data-ui="ref-type" value={tenantType} onChange={(e) => setTenantType(e.target.value as TenantType | 'all')} aria-label="種類">
                <option value="all">すべての種類</option>
                {(Object.keys(TENANT_TYPE_NAME) as TenantType[]).map((t) => (
                  <option key={t} value={t}>
                    {TENANT_TYPE_NAME[t]}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <div className="dialog-body">
          {tab === 'quick' && (
            <>
              {quickReference(data).map((section) => (
                <section key={section.title}>
                  <h3>{section.title}</h3>
                  <dl className="ref-rows">
                    {section.rows.map((r) => (
                      <div key={r.label}>
                        <dt>{r.label}</dt>
                        <dd>{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              <section>
                <h3>図案と記号</h3>
                <div className="legend-icons">
                  {(Object.keys(CATEGORY_NAME) as Category[]).map((c) => (
                    <span key={c}>
                      <CategoryBadge category={c} title={CATEGORY_NAME[c]} /> {CATEGORY_NAME[c]}
                    </span>
                  ))}
                </div>
                <dl className="ref-rows">
                  {LEGEND.map((r) => (
                    <div key={r.label}>
                      <dt>{r.label}</dt>
                      <dd>{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            </>
          )}
          {tab === 'cards' && (
            <ul className="catalog">
              {filterCards(data, query, category).map((c) => (
                <li key={c.key} className="catalog-card">
                  <div className="card-title">
                    <CategoryBadge category={c.category} title={CATEGORY_NAME[c.category]} /> {c.name}
                    <span className="muted">{c.copies}枚</span>
                  </div>
                  <div className="card-stats num">
                    {CATEGORY_NAME[c.category]}・費用{c.cost}・行動{c.actions}・得点{c.points}・受入{' '}
                    {c.capacity === null ? 'なし' : `${TENANT_TYPE_NAME[c.capacity.tenantType]}${c.capacity.count}`}
                  </div>
                  <div className="card-text">特性: {c.traits.length === 0 ? 'なし' : c.traits.map((t) => TRAIT_NAME[t]).join('・')}</div>
                  <div className="card-text">立地: {c.placement.text}</div>
                </li>
              ))}
            </ul>
          )}
          {tab === 'tenants' && (
            <ul className="catalog">
              {filterTenants(data, query, tenantType).map((t) => (
                <li key={t.key} className="catalog-card">
                  <div className="card-title">
                    {t.name} <span className="muted">{t.copies}人</span>
                  </div>
                  <div className="card-stats num">
                    {TENANT_TYPE_NAME[t.tenantType]}・家賃{t.rent}
                  </div>
                  <div className="card-text">好み: {t.preference.text}</div>
                </li>
              ))}
            </ul>
          )}
          {tab === 'contracts' && (
            <ul className="catalog">
              {filterContracts(data, query).map((c) => (
                <li key={c.key} className="catalog-card">
                  <div className="card-title">
                    {c.name}
                    <span className="muted">{data.constants.contractPoints}点</span>
                  </div>
                  <div className="card-text">{c.text}</div>
                </li>
              ))}
              <li className="muted">1対局で使う公募は {data.constants.contractsPerGame} 件で、残りは使いません。</li>
            </ul>
          )}
          {tab === 'history' && state !== null && (
            <ol className="history">
              {state.history.map((h) => (
                <li key={h.order}>
                  {cellName(h.cell, state.board.size)}: {seatName(h.owner)}の
                  {h.cardId === null ? (h.what === 'bridge' ? '橋' : '道') : cardDef(data, h.cardId).name}
                </li>
              ))}
              {state.history.length === 0 && <li className="muted">まだ何も建っていません。</li>}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
