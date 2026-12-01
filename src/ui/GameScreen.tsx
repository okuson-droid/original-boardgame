// 対局の画面である。人の席(HUMAN_SEAT)から見てよい情報だけを表示し、選択肢は getOptions と同じ pending.options から作る。
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameData } from '../data';
import {
  cellName,
  contractStatus,
  explain,
  finalScores,
  fitCells,
  labelOf,
  optionPitfalls,
  overlay,
  scoreNow,
  standingPitfalls,
  targetOf,
  viewFor,
  type GameState,
} from '../game';
import { DEFAULT_DATA } from '../game/engine';
import { CATEGORY_NAME, PENDING_NAME, PHASE_NAME, TENANT_TYPE_NAME, TRAIT_NAME, cardDef, contractDef, tenantDef } from '../../tools/play/text';
import { Board } from './Board';
import { CATEGORY_GLYPH, SEAT_CLASS, playerName } from './names';
import { HUMAN_SEAT, type GameSession } from './useGame';

const RULES_URL = 'https://github.com/okuson-droid/original-boardgame/blob/main/rules.md';

const TERRAIN_NAME = { plain: '平地', river: '川', hill: '丘', monument: '史跡', station: '駅' } as const;

const BUTTON_VERBS = new Set(['declare', 'done', 'exec', 'withdraw', 'evict', 'stop', 'pass', 'buy']);

type Props = {
  readonly session: GameSession;
  readonly onNewGame: () => void;
  readonly fast: boolean;
  readonly onFast: (fast: boolean) => void;
  readonly autoExec: boolean;
  readonly onAutoExec: (auto: boolean) => void;
};

/** 選択肢のボタン。選ぶ前の注意があれば添え、押すときに確かめる。 */
const OptionButton = ({ state, id, onPlay, label }: { state: GameState; id: string; onPlay: (id: string) => void; label?: string }) => {
  const pitfalls = optionPitfalls(state, HUMAN_SEAT, id);
  return (
    <div className="option">
      <button
        type="button"
        className={`option-button ${pitfalls.length > 0 ? 'warn' : ''}`}
        onClick={() => {
          if (pitfalls.length > 0 && !window.confirm(`${pitfalls.map((p) => p.message).join('\n')}\n\nこのまま選ぶ?`)) return;
          onPlay(id);
        }}
      >
        {label ?? labelOf(state, id)}
      </button>
      {pitfalls.map((p) => (
        <div key={p.code} className="pitfall">
          ⚠ {p.message}
        </div>
      ))}
    </div>
  );
};

const CardDetail = ({ data, cardId }: { data: GameData; cardId: string }) => {
  const def = cardDef(data, cardId);
  const capacity = def.capacity === null ? 'なし' : `${TENANT_TYPE_NAME[def.capacity.tenantType]}${def.capacity.count}`;
  const traits = def.traits.length === 0 ? 'なし' : def.traits.map((t) => TRAIT_NAME[t]).join('・');
  return (
    <div className="card-detail">
      <div className="card-title">
        <span className={`cat cat-${def.category}`}>{CATEGORY_GLYPH[def.category]}</span> {def.name}
      </div>
      <div className="card-stats">
        費用 {def.cost}・行動 {def.actions}・得点 {def.points}・受入 {capacity}・特性 {traits}
      </div>
      <div className="card-place">立地: {def.placement.text}</div>
    </div>
  );
};

export const GameScreen = ({ session, onNewGame, fast, onFast, autoExec, onAutoExec }: Props) => {
  const { state, saved, log, aiThinking, canUndo, play, undo } = session;
  const data = DEFAULT_DATA;
  const view = viewFor(state, HUMAN_SEAT);
  const size = view.board.size;
  const pending = view.pending;
  const myTurn = pending !== null && pending.player === HUMAN_SEAT;
  const options = useMemo(() => (myTurn ? (pending?.options ?? []) : []), [myTurn, pending?.options]);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [selectedCard, setSelectedCard] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const name = (seat: number) => playerName(seat, saved.profiles);

  useEffect(() => {
    if (pending?.kind !== 'design' || !myTurn) setSelectedCard(null);
  }, [pending?.kind, myTurn]);
  useEffect(() => {
    const el = logRef.current;
    if (el !== null) el.scrollTop = el.scrollHeight;
  }, [log.length]);

  const cellOptions = (cell: number) =>
    options.filter((id) => {
      const t = targetOf(state, id);
      return t !== null && (t.type === 'cell' || t.type === 'card' || t.type === 'tenant') && t.cell === cell;
    });

  const active = useMemo(() => {
    const set = new Set<number>();
    for (const id of options) {
      const t = targetOf(state, id);
      if (t === null) continue;
      if (selectedCard !== null) {
        if (t.type === 'card' && t.cardId === selectedCard) set.add(t.cell);
      } else if (t.type === 'cell' || t.type === 'tenant') set.add(t.cell);
    }
    return set;
  }, [options, selectedCard, state]);

  const onSelectCell = (cell: number) => {
    setSelectedCell(cell);
    // カードを選んでいて、その区画に描けるなら、そのまま描く。
    if (selectedCard !== null) {
      const id = `draw:${selectedCard}:${cellName(cell, size)}`;
      if (options.includes(id) && optionPitfalls(state, HUMAN_SEAT, id).length === 0) {
        play(id);
        setSelectedCard(null);
      }
    }
  };

  const buttons = options.filter((id) => BUTTON_VERBS.has(id));
  const contractOptions = new Set(options.filter((id) => id.startsWith('contract:')));
  const itemOptions = options.filter((id) => id.startsWith('work:') || id.startsWith('cancel:'));
  const takeOptions = options.filter((id) => id.startsWith('take:'));
  const redesignOptions = options.filter((id) => id.startsWith('redesign:'));

  const me = view.players[HUMAN_SEAT];
  const self = view.self;
  const myScore = scoreNow(state, HUMAN_SEAT);
  const entries = overlay(state, HUMAN_SEAT);
  const limit = view.players.length * data.constants.recruitLimitPerPlayer;
  const leaving = view.round >= data.constants.rounds ? 0 : Math.max(0, view.recruit.length + view.preview.length - limit);

  const over = view.phase === 'over';

  const selectedInfo = (() => {
    if (selectedCell === null) return null;
    const t = view.board.terrain[selectedCell] ?? 'plain';
    const s = view.city[selectedCell];
    const lines: string[] = [];
    if (s?.kind === 'building') {
      const def = cardDef(data, s.cardId);
      const tenants = s.tenants.map((id) => `${tenantDef(data, id).name}(家賃${tenantDef(data, id).rent})`).join('、');
      lines.push(`${name(s.owner)}の${def.name}(${CATEGORY_NAME[def.category]}・得点${def.points})`);
      if (def.capacity !== null) lines.push(`入居 ${s.tenants.length}/${def.capacity.count}${tenants === '' ? '' : `: ${tenants}`}`);
    } else if (s !== null && s !== undefined) {
      lines.push(`${name(s.owner)}の${s.kind === 'bridge' ? '橋' : '道'}`);
    }
    const mine = entries.filter((e) => e.cell === selectedCell);
    for (const e of mine) lines.push(`自分の図面: ${e.itemId}${e.applied ? '' : '(重ね図で飛ばされる)'}`);
    const here = cellOptions(selectedCell);
    const why =
      selectedCard !== null && myTurn && pending?.kind === 'design' && !here.some((id) => id.startsWith(`draw:${selectedCard}:`))
        ? explain(state, HUMAN_SEAT, { type: 'card', cardId: selectedCard, cell: selectedCell })
        : null;
    return (
      <div className="cell-info">
        <div className="cell-info-title">
          {cellName(selectedCell, size)}({TERRAIN_NAME[t]})
        </div>
        {lines.map((l) => (
          <div key={l}>{l}</div>
        ))}
        {why !== null && <div className="why">{cardDef(data, selectedCard ?? '').name}を描けない: {why}</div>}
        {here.length > 0 && (
          <div className="options">
            {here.map((id) => (
              <OptionButton key={id} state={state} id={id} onPlay={(x) => { play(x); setSelectedCard(null); }} />
            ))}
          </div>
        )}
      </div>
    );
  })();

  const turnText = (() => {
    if (pending === null) return '終局';
    if (myTurn) return `あなたの番(${PENDING_NAME[pending.kind]})`;
    return `${name(pending.player)} の番(${PENDING_NAME[pending.kind]})…`;
  })();

  const guide = (() => {
    if (!myTurn || pending === null) return null;
    switch (pending.kind) {
      case 'design':
        return selectedCard === null
          ? '光っている区画を押すと道を描ける。手札のカードを押すと、建物を描ける区画が光る。行動力を使い終えたら「設計を終える」。'
          : `${cardDef(data, selectedCard).name}を描ける区画が光っている。押すと描く。もう一度カードを押すと選択をやめる。`;
      case 'execute':
        return '図面の先頭の行動は実行できる。実行するか、自分から撤回する(費用を払わない)かを選ぶ。';
      case 'conflict':
        return '図面の先頭の行動が衝突した。撤回するか、光っている区画へ設計変更するか(立ち退きが選べればそれも)を選ぶ。';
      case 'intake':
      case 'fill':
        return '募集の入居者を、自分の建物の空きに迎える。光っている区画を押すか、下の一覧から選ぶ。';
    }
  })();

  return (
    <div className="game">
      <header className="status">
        <div className="status-main">
          <strong>
            ラウンド {view.round}/{data.constants.rounds}・{PHASE_NAME[view.phase]}
          </strong>
          <span className={`turn ${myTurn ? 'mine' : ''}`}>{turnText}</span>
        </div>
        <div className="status-order">
          受付順:{' '}
          {view.order.map((seat, i) => (
            <span key={seat} className={`chip ${SEAT_CLASS[seat] ?? ''}`}>
              {i + 1}. {name(seat)}
            </span>
          ))}
        </div>
      </header>

      <div className="layout">
        <section className="left">
          <Board state={state} view={view} data={data} active={active} selected={selectedCell} onSelect={onSelectCell} />
          <div className="legend">
            <span className="chip seat-0">あなた</span>
            <span className="chip seat-1">{name(1)}</span>
            <span className="chip seat-2">{name(2)}</span>
            <span>住 住宅・店・工 工場・公 公共・数字は入居/定員・点線は自分の図面・?は設計中</span>
          </div>
          {selectedInfo}
        </section>

        <section className="right">
          {over ? (
            <div className="panel result">
              <h2>結果</h2>
              <table>
                <thead>
                  <tr>
                    <th>順位</th>
                    <th>席</th>
                    <th>建物</th>
                    <th>住宅</th>
                    <th>道</th>
                    <th>公募</th>
                    <th>資金</th>
                    <th>合計</th>
                  </tr>
                </thead>
                <tbody>
                  {[...finalScores(state)]
                    .sort((a, b) => a.rank - b.rank)
                    .map((s) => (
                      <tr key={s.seat} className={s.seat === HUMAN_SEAT ? 'me' : ''}>
                        <td>{s.rank}</td>
                        <td>{name(s.seat)}</td>
                        <td>{s.buildings}</td>
                        <td>{s.houseBonus}</td>
                        <td>{s.roads}</td>
                        <td>{s.contracts}</td>
                        <td>{s.money}</td>
                        <td>
                          <strong>{s.total}</strong>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              <button type="button" className="primary" onClick={onNewGame}>
                新しい対局
              </button>
            </div>
          ) : (
            <div className="panel actions">
              <h2>できること</h2>
              {aiThinking && <div className="thinking">{turnText}</div>}
              {guide !== null && <p className="guide">{guide}</p>}
              {standingPitfalls(state, HUMAN_SEAT).map((p) => (
                <div key={p.code} className="pitfall">
                  ⚠ {p.message}
                </div>
              ))}
              {[...takeOptions, ...redesignOptions].length > 0 && (
                <div className="options">
                  {[...takeOptions, ...redesignOptions].map((id) => (
                    <OptionButton key={id} state={state} id={id} onPlay={play} />
                  ))}
                </div>
              )}
              {buttons.length > 0 && (
                <div className="options">
                  {buttons.map((id) => (
                    <OptionButton key={id} state={state} id={id} onPlay={play} />
                  ))}
                </div>
              )}
              <div className="tools">
                <button type="button" disabled={!canUndo} onClick={undo}>
                  1手戻す
                </button>
                <label>
                  <input type="checkbox" checked={fast} onChange={(e) => onFast(e.target.checked)} /> AI を速く
                </label>
                <label>
                  <input type="checkbox" checked={autoExec} onChange={(e) => onAutoExec(e.target.checked)} /> 実行の場面は自動で実行する(撤回を選ばない)
                </label>
              </div>
            </div>
          )}

          {me !== undefined && self !== null && (
            <div className="panel">
              <h2>あなた</h2>
              <div>
                資金 {me.money}・行動力 {self.ap}・着工の宣言 {self.declared ? 'あり' : 'なし'}
              </div>
              <div className="muted">
                いま終わった場合: 建物{myScore.buildings}・住宅{myScore.houseBonus}・道{myScore.roads}・公募{myScore.contracts}・資金
                {myScore.money} = <strong>{myScore.total}点</strong>
              </div>
              <h3>手札({self.hand.length}枚)</h3>
              <div className="hand">
                {self.hand.map((id) => {
                  const drawable = options.some((o) => o.startsWith(`draw:${id}:`));
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`hand-card ${selectedCard === id ? 'selected' : ''} ${drawable ? 'drawable' : ''}`}
                      onClick={() => {
                        const next = selectedCard === id ? null : id;
                        setSelectedCard(next);
                        // 狭い画面では盤面が見えないので、盤面へ移る。
                        if (next !== null && window.innerWidth <= 860) document.querySelector('.board')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }}
                    >
                      <CardDetail data={data} cardId={id} />
                      {myTurn && pending?.kind === 'design' && !drawable && <div className="muted">いまは描ける区画がない</div>}
                    </button>
                  );
                })}
              </div>
              <h3>図面({self.plan.length}件)</h3>
              {self.plan.length === 0 && <div className="muted">なし</div>}
              <ol className="plan">
                {self.plan.map((item) => {
                  const entry = entries.find((e) => e.itemId === item.id);
                  const body =
                    item.kind === 'road'
                      ? `${cellName(item.cell, size)} に${view.board.terrain[item.cell] === 'river' ? '橋' : '道'}`
                      : item.kind === 'building'
                        ? `${cardDef(data, item.cardId).name} を ${cellName(item.cell, size)} に`
                        : `公募「${contractDef(data, item.key).name}」`;
                  const cancel = itemOptions.find((o) => o === `cancel:${item.id}`);
                  return (
                    <li key={item.id}>
                      {body}
                      {entry !== undefined && !entry.applied && <span className="bad">(重ね図で飛ばされる)</span>}
                      {cancel !== undefined && (
                        <button type="button" className="small" onClick={() => play(cancel)}>
                          取り消す
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
              {self.drafts.length > 0 && (
                <>
                  <h3>設計中</h3>
                  <ul className="plan">
                    {self.drafts.map((d) => {
                      const def = cardDef(data, d.cardId);
                      const work = itemOptions.find((o) => o === `work:${d.id}`);
                      const cancel = itemOptions.find((o) => o === `cancel:${d.id}`);
                      return (
                        <li key={d.id}>
                          {def.name} を {cellName(d.cell, size)} に(進み {d.progress}/{def.actions})
                          {work !== undefined && <OptionButton state={state} id={work} onPlay={play} label="設計を進める" />}
                          {cancel !== undefined && (
                            <button type="button" className="small" onClick={() => play(cancel)}>
                              取り消す
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          )}

          <div className="panel">
            <h2>公募</h2>
            <ul className="contracts">
              {contractStatus(state, HUMAN_SEAT).map((c) => (
                <li key={c.key}>
                  <div>
                    <strong>{c.name}</strong>({data.constants.contractPoints}点): {c.text}
                  </div>
                  <div className="muted">
                    {c.owner !== null
                      ? `${name(c.owner)}が取得`
                      : `重ね図で${c.satisfied ? '満たす' : `満たさない(${c.detail})`}${
                          c.othersSatisfying.length > 0 ? `・いま満たしている: ${c.othersSatisfying.map(name).join('、')}` : ''
                        }`}
                  </div>
                  {contractOptions.has(`contract:${c.key}`) && (
                    <OptionButton state={state} id={`contract:${c.key}`} onPlay={play} label="この公募に応じる(行動力1)" />
                  )}
                </li>
              ))}
            </ul>
            <div className="muted">伏せてある公募 {view.hiddenContractCount}件</div>
          </div>

          <div className="panel">
            <h2>募集と予告</h2>
            <h3>
              募集({view.recruit.length}人、古い順){leaving > 0 && <span className="muted">・先頭の{leaving}人は次の収入フェイズで去る見込み</span>}
            </h3>
            <ul className="tenants">
              {view.recruit.map((id) => {
                const def = tenantDef(data, id);
                const fits = fitCells(state, HUMAN_SEAT, id);
                return (
                  <li key={id}>
                    <strong>{def.name}</strong> {TENANT_TYPE_NAME[def.tenantType]}・家賃{def.rent}・好み: {def.preference.text}
                    {fits.length > 0 && <span className="good">(迎えられる: {fits.map((c) => cellName(c, size)).join(' ')})</span>}
                  </li>
                );
              })}
            </ul>
            <h3>予告({view.preview.length}人)</h3>
            <ul className="tenants">
              {view.preview.map((id) => {
                const def = tenantDef(data, id);
                return (
                  <li key={id}>
                    <strong>{def.name}</strong> {TENANT_TYPE_NAME[def.tenantType]}・家賃{def.rent}・好み: {def.preference.text}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="panel">
            <h2>各席</h2>
            <table className="players">
              <thead>
                <tr>
                  <th>席</th>
                  <th>資金</th>
                  <th>手札</th>
                  <th>図面</th>
                  <th>設計中</th>
                  <th>建物</th>
                  <th>公募</th>
                  <th>得点</th>
                </tr>
              </thead>
              <tbody>
                {view.players.map((p) => {
                  const buildings = view.city.filter((s) => s?.kind === 'building' && s.owner === p.seat).length;
                  return (
                    <tr key={p.seat} className={p.seat === HUMAN_SEAT ? 'me' : ''}>
                      <td>
                        <span className={`chip ${SEAT_CLASS[p.seat] ?? ''}`}>{name(p.seat)}</span>
                        {p.declared === true && ' 着工'}
                      </td>
                      <td>{p.money}</td>
                      <td>{p.handCount}</td>
                      <td>{p.planCount}</td>
                      <td>{p.draftCount}</td>
                      <td>{buildings}</td>
                      <td>{p.contracts.length}</td>
                      <td>{scoreNow(state, p.seat).total}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="muted">
              山札 {view.cardDeckCount}枚・入居者の山 {view.tenantDeckCount}人。他の席の手札・図面の数は、設計フェイズの間はフェイズの始めの値。
            </div>
          </div>

          <div className="panel">
            <h2>出来事</h2>
            <div className="log" ref={logRef}>
              {log.map((l, i) => (
                <div key={i} className={`${l.text.startsWith('──') ? 'log-phase' : ''} ${l.mine ? 'log-mine' : ''}`}>
                  {l.text.replace(/席(\d)/g, (_, d: string) => name(Number(d)))}
                </div>
              ))}
            </div>
          </div>

          <div className="panel footer">
            <a href={RULES_URL} target="_blank" rel="noreferrer">
              ルール(rules.md)
            </a>
            <span className="muted">シード {saved.record.seed}・{saved.record.moves.length}手</span>
            <button
              type="button"
              className="small"
              onClick={() => {
                if (window.confirm('この対局をやめて、新しい対局を始める?')) onNewGame();
              }}
            >
              新しい対局
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
