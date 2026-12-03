// 対局の画面である。状態の変更は session.ts(src/game の関数の呼び出し)だけで行い、判定は src/game に任せる。
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { chooseMove, PROFILES } from '../ai/agent';
import { SCREEN_CONSTANTS } from '../data';
import {
  DEFAULT_DATA,
  PENDING_NAME,
  PHASE_NAME,
  cardDef,
  displayEvents,
  eventText,
  explain,
  finalScores,
  labelOf,
  overlay,
  tenantDef,
  viewFor,
  type GameState,
  type PlayerView,
  type ReplayRecord,
} from '../game';
import { Band, type BandButton } from './Band';
import { BoardView } from './BoardView';
import { advanceClock, startClock, thinkingTime, type Turn } from './clock';
import { cautionFor } from './confirm';
import { downloadRecord } from './files';
import { activeCells, cellLabel, gestureOf, liftables, optionAtCell, sameLift, type Lift } from './gestures';
import { Magnifier } from './Magnifier';
import { ContractsPanel, LogPanel, MyPanel, SafetyNet, TownPanel, type Enlarged, type LogLine } from './Panels';
import { Plaques } from './Plaques';
import { ReferenceDialog } from './Reference';
import {
  currentState,
  isHuman,
  needsCurtain,
  nextViewer,
  play,
  redo,
  undo,
  undoableCount,
  undoToTurnStart,
  type GameSetup,
  type Session,
} from './session';
import { aiDelay, type Settings } from './settings';
import { playTurnSound, unlockAudio } from './sound';
import { browserStorage, saveGame } from './storage';
import { TipLayer } from './Tooltip';
import { useMedia } from './useMedia';

type Props = {
  readonly initial: Session;
  /** 保存してあった思考時間の合計。 */
  readonly initialThinking: readonly number[] | undefined;
  readonly settings: Settings;
  readonly onSettings: (s: Settings) => void;
  readonly onExit: () => void;
  /** 終局した対局の記録を再生する。 */
  readonly onReplay: (record: ReplayRecord, setup: GameSetup) => void;
};

const SHORT: Readonly<Record<string, string>> = {
  declare: '着工を宣言',
  buy: '行動力+1',
  done: '設計を終える',
  exec: '実行する',
  withdraw: '撤回する',
  evict: '立ち退かせる',
  stop: '入居を終える',
  pass: 'パスする',
};

const SLOT_ORDER: readonly string[] = ['declare', 'buy', 'done', 'exec', 'evict', 'withdraw', 'stop', 'pass'];

type Tab = 'me' | 'town' | 'contracts' | 'log';

const TAB_NAME: Readonly<Record<Tab, string>> = { me: '自分', town: '募集', contracts: '公募', log: 'ログ' };

const logLines = (session: Session, viewer: number): LogLine[] => {
  const names = (text: string) => text.replace(/席(\d+)/g, (m, d: string) => session.setup.seats[Number(d)]?.name ?? m);
  const lines: LogLine[] = [];
  session.states.forEach((state, i) => {
    const visible = state.events.filter((e) => e.visibleTo === 'all' || e.visibleTo === viewer);
    displayEvents(visible, viewer).forEach((e, j) => {
      const text = eventText(DEFAULT_DATA, state.board.size, e);
      lines.push({ key: `${i}-${j}`, seat: 'seat' in e ? e.seat : null, text: names(text), heading: text.startsWith('──') });
    });
  });
  return lines;
};

/** 区画の情報の文(公開情報と、画面の持ち主の重ね図から)。 */
const cellInfo = (state: GameState, view: PlayerView, cell: number, seatName: (s: number) => string, lift: Lift | null): string => {
  const viewer = view.viewer;
  const s = view.city[cell];
  const parts = [cellLabel(state, cell)];
  const terrain = { plain: '平地', river: '川', hill: '丘', monument: '史跡', station: '駅' }[view.board.terrain[cell] ?? 'plain'];
  parts.push(terrain);
  if (s?.kind === 'building') {
    const def = cardDef(DEFAULT_DATA, s.cardId);
    const tenants = s.tenants.map((t) => tenantDef(DEFAULT_DATA, t).name).join('・');
    parts.push(`${seatName(s.owner)}の${def.name}(得点${def.points}${def.capacity === null ? '' : `・入居 ${s.tenants.length}/${def.capacity.count}`}${tenants === '' ? '' : `: ${tenants}`})`);
  } else if (s !== null && s !== undefined) {
    parts.push(`${seatName(s.owner)}の${s.kind === 'bridge' ? '橋' : '道'}`);
  }
  if (view.self !== null) {
    const self = view.self;
    for (const e of overlay(state, viewer).filter((x) => x.cell === cell)) {
      const index = self.plan.findIndex((p) => p.id === e.itemId);
      const item = self.plan[index];
      const draft = self.drafts.find((d) => d.id === e.itemId);
      const what =
        item?.kind === 'road' ? '道' : item?.kind === 'building' ? cardDef(DEFAULT_DATA, item.cardId).name : draft !== undefined ? `${cardDef(DEFAULT_DATA, draft.cardId).name}(設計中)` : '';
      if (what !== '') parts.push(`自分の図面${index >= 0 ? `の${index + 1}番目` : ''}: ${what}${e.applied ? '' : '(重ね図で飛ばされます)'}`);
    }
  }
  if (lift?.type === 'card' && state.pending?.player === viewer) {
    const why = explain(state, viewer, { type: 'card', cardId: lift.id, cell });
    if (why !== null) parts.push(`${cardDef(DEFAULT_DATA, lift.id).name}は置けません: ${why}`);
  }
  return parts.join('・');
};

const turnOf = (state: GameState): Turn => ({ seat: state.pending?.player ?? null, round: state.round, designing: state.phase === 'design' });

export const GameView = ({ initial, initialThinking, settings, onSettings, onExit, onReplay }: Props) => {
  const [session, setSession] = useState(initial);
  const state = currentState(session);
  const { setup } = session;
  const [viewer, setViewer] = useState(() => nextViewer(null, state, setup));
  const [lift, setLift] = useState<Lift | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ option: string; messages: readonly string[] } | null>(null);
  const [tab, setTab] = useState<Tab>('me');
  const [showResult, setShowResult] = useState(true);
  const [enlarged, setEnlarged] = useState<Enlarged | null>(null);
  const [reference, setReference] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 思考時間は画面だけの値である(局面には入れない)。時計は表示のためだけに読む。
  const [clock, setClock] = useState(() => startClock(setup.players, turnOf(state), Date.now(), initialThinking));
  const [now, setNow] = useState(() => Date.now());
  const touch = useMedia('(pointer: coarse)');
  const tabbed = useMedia('(max-width: 899px), (max-height: 520px)');

  const seatName = useCallback((s: number) => setup.seats[s]?.name ?? `席${s}`, [setup]);
  const target = nextViewer(viewer, state, setup);
  const curtain = needsCurtain(viewer, target, setup);
  useEffect(() => {
    if (!curtain && target !== viewer) setViewer(target);
  }, [curtain, target, viewer]);

  const turnKey = `${state.pending?.player ?? -1}:${state.round}:${state.phase}`;
  useEffect(() => {
    setClock((c) => advanceClock(c, turnOf(state), Date.now()));
    // 選ぶ人・ラウンド・フェイズが変わったときだけ進める。
  }, [turnKey]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const at = Date.now();
    saveGame(browserStorage(), session, clock.totals.map((_, seat) => thinkingTime(clock, seat, at)));
  }, [session, clock]);

  // 手番の音。画面を開いた直後は鳴らさない。人の席の番は目立つ音、それ以外は小さく1音。
  const soundSeat = state.pending?.player ?? -1;
  const firstSound = useRef(true);
  useEffect(() => {
    if (firstSound.current) {
      firstSound.current = false;
      return;
    }
    if (!settings.sound || settings.speed === 'none' || soundSeat < 0) return;
    playTurnSound(isHuman(setup, soundSeat));
  }, [soundSeat, settings.sound, settings.speed, setup]);
  useEffect(() => {
    document.addEventListener('pointerdown', unlockAudio);
    return () => document.removeEventListener('pointerdown', unlockAudio);
  }, []);

  const pending = state.pending;
  const myTurn = !curtain && pending !== null && pending.player === viewer && isHuman(setup, viewer);
  const options = useMemo(() => (myTurn ? (pending?.options ?? []) : []), [myTurn, pending]);
  const liftable = useMemo(() => liftables(state, options), [state, options]);
  const view = viewFor(state, curtain ? -1 : viewer);

  // 局面が変わったら、使えなくなった持ち上げと確認を下ろす。
  useEffect(() => {
    setLift((l) => (l !== null && liftable.some((x) => sameLift(x, l)) ? l : null));
    setConfirm(null);
  }, [state, liftable]);

  const commit = useCallback((option: string) => {
    setSession((s) => {
      const p = currentState(s).pending;
      return p !== null && p.options.includes(option) ? play(s, option) : s;
    });
    setLift(null);
    setSelected(null);
    setConfirm(null);
  }, []);

  const choose = useCallback(
    (option: string) => {
      const caution = cautionFor(state, option);
      if (caution.messages.length > 0) setConfirm({ option, messages: caution.messages });
      else commit(option);
    },
    [commit, state],
  );

  // AI の手、候補が1つの選択待ち、設定で自動にした実行の場面は、自動で答える(答えも手の列に記録する)。
  useEffect(() => {
    if (pending === null) return undefined;
    const human = isHuman(setup, pending.player);
    let fixed: string | null = null;
    if (human) {
      if (curtain) return undefined;
      if (pending.options.length === 1) fixed = pending.options[0] ?? null;
      else if (settings.autoExec && pending.kind === 'execute') fixed = 'exec';
      else return undefined;
    }
    const delay = human ? Math.min(aiDelay(settings.speed), 200) : aiDelay(settings.speed);
    const timer = window.setTimeout(() => {
      let move = fixed;
      if (move === null) {
        const profile = PROFILES[setup.seats[pending.player]?.profile ?? 'balanced'] ?? PROFILES.balanced;
        if (profile === undefined) return;
        // 打ち手の乱数はシードと手数から作る。再読み込みしても同じ局面なら同じ手を選ぶ。
        const rng = { s: (setup.seed ^ Math.imul(session.record.moves.length + 1, 2654435761)) >>> 0 };
        move = chooseMove(state, profile, rng);
      }
      commit(move);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [commit, curtain, pending, session.record.moves.length, settings.autoExec, settings.speed, setup, state]);

  const undoable = myTurn ? undoableCount(session) : 0;
  const canRedo = myTurn && session.redo.length > 0 && session.redo[session.redo.length - 1]?.seat === viewer;
  const doUndo = useCallback(() => setSession((s) => undo(s)), []);
  const doTurnStart = useCallback(() => setSession((s) => undoToTurnStart(s)), []);
  const doRedo = useCallback(() => setSession((s) => redo(s)), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey && undoable > 0) doUndo();
      else if ((k === 'y' || (k === 'z' && e.shiftKey)) && canRedo) doRedo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canRedo, doRedo, doUndo, undoable]);

  // 検査用(#e2e のときだけ): 他の席の非公開のカードの個体 ID を返す。DOM に漏れていないかを確かめるために使う。
  // DOM の更新と同じ時点で差し替える(useLayoutEffect)。検査が、局面と DOM を食い違ったまま読まないようにするためである。
  useLayoutEffect(() => {
    if (!window.location.hash.includes('e2e')) return;
    (window as unknown as Record<string, unknown>).__bunkiE2E = () => ({
      viewer,
      curtain,
      over: state.phase === 'over',
      hidden: state.players
        .filter((p) => p.seat !== viewer)
        .flatMap((p) => [...p.hand, ...p.plan.flatMap((i) => (i.kind === 'building' ? [i.cardId] : [])), ...p.drafts.map((d) => d.cardId)]),
    });
  }, [curtain, state, viewer]);

  const active = useMemo(() => activeCells(state, options, lift), [state, options, lift]);
  const targets = useMemo(() => {
    const m = new Map<number, string>();
    for (const cell of active) {
      const o = optionAtCell(state, options, lift, cell);
      if (o !== null) m.set(cell, o);
    }
    return m;
  }, [active, lift, options, state]);

  const onCell = (cell: number) => {
    const option = targets.get(cell);
    if (touch || option === undefined) {
      setSelected(cell);
      return;
    }
    choose(option);
  };
  const onLift = (l: Lift) => {
    setLift((cur) => (sameLift(cur, l) ? null : l));
    setSelected(null);
    if (tabbed) document.querySelector('.board-frame')?.scrollIntoView({ behavior: settings.speed === 'normal' ? 'smooth' : 'auto', block: 'center' });
  };

  const lines = useMemo(() => logLines(session, curtain ? -1 : viewer), [curtain, session, viewer]);

  // 帯。
  const who = pending === null ? '終局' : `${seatName(pending.player)}の番`;
  const selectedOption = selected === null ? undefined : targets.get(selected);
  let text: ReactNode;
  let slots: (BandButton | null)[];
  if (confirm !== null) {
    text = (
      <span className="band-confirm">
        {confirm.messages.map((m) => (
          <span key={m}>{m}</span>
        ))}
        <span>「{labelOf(state, confirm.option)}」を選びますか。</span>
      </span>
    );
    slots = [
      { key: 'yes', label: 'はい', target: 'confirm', primary: true, onClick: () => commit(confirm.option) },
      { key: 'no', label: 'やめる', ui: 'confirm-cancel', onClick: () => setConfirm(null) },
      null,
      null,
    ];
  } else {
    const buttons = SLOT_ORDER.filter((b) => options.includes(b)).map(
      (b): BandButton => ({ key: b, label: SHORT[b] ?? b, title: labelOf(state, b), target: b, primary: b === 'exec', onClick: () => choose(b) }),
    );
    slots = [buttons[0] ?? null, buttons[1] ?? null, buttons[2] ?? null, null];
    if (selectedOption !== undefined) {
      slots[3] = { key: 'decide', label: '決定', title: labelOf(state, selectedOption), target: selectedOption, primary: true, onClick: () => choose(selectedOption) };
    }
    if (pending === null) text = '対局が終わりました。';
    else if (!myTurn) text = `${PHASE_NAME[state.phase]}。${seatName(pending.player)}が選んでいます(${PENDING_NAME[pending.kind]})。`;
    else if (selectedOption !== undefined) text = `${labelOf(state, selectedOption)}。よければ「決定」を押してください。`;
    else if (pending.kind === 'design') {
      text =
        lift?.type === 'card'
          ? `${cardDef(DEFAULT_DATA, lift.id).name}を描く区画を押してください。もう一度カードを押すと戻します。`
          : `ラウンド${state.round}の設計です。光る区画を押すと道を描きます。建物は手札のカードを選んでから区画を押します(行動力 ${view.self?.ap ?? 0})。`;
    } else if (pending.kind === 'execute') text = `図面の先頭は実行できます。実行するか、自分から撤回する(費用を払わない)かを選んでください。`;
    else if (pending.kind === 'conflict') text = '図面の先頭が衝突しました。撤回するか、光る区画へ設計変更するかを選んでください。';
    else text = lift?.type === 'tenant' ? `${tenantDef(DEFAULT_DATA, lift.id).name}を迎える建物を押してください。` : '募集の入居者を選び、光る建物を押してください。';
  }
  const history: (BandButton | null)[] = [
    undoable > 0 ? { key: 'undo', label: '取り消し', ui: 'undo', onClick: doUndo } : null,
    undoable >= 2 ? { key: 'turn', label: '手番の最初へ', ui: 'turn-start', onClick: doTurnStart } : null,
    canRedo ? { key: 'redo', label: 'やり直し', ui: 'redo', onClick: doRedo } : null,
  ];

  const info = hover ?? selected;
  const tips = useMemo(() => {
    const m = new Map<number, string>();
    for (let cell = 0; cell < view.board.size * view.board.size; cell += 1) m.set(cell, cellInfo(state, view, cell, seatName, lift));
    return m;
    // view は state・viewer・curtain から決まる。
  }, [state, viewer, curtain, seatName, lift]);
  const common = { state, view, data: DEFAULT_DATA, setup, options, lift, liftable, onLift, onChoose: choose, onEnlarge: setEnlarged };
  const panels: Record<Tab, ReactNode> = {
    me: <MyPanel {...common} />,
    town: <TownPanel {...common} />,
    contracts: <ContractsPanel {...common} />,
    log: <LogPanel lines={lines} setup={setup} />,
  };
  const tabMark: Record<Tab, boolean> = {
    me: options.some((o) => {
      const g = gestureOf(state, o);
      return g?.kind === 'item' || (g?.kind === 'place' && g.lift.type === 'card');
    }),
    town: options.some((o) => o.startsWith('take:')),
    contracts: options.some((o) => o.startsWith('contract:')),
    log: false,
  };

  const over = state.phase === 'over';

  return (
    <div className={`game ${tabbed ? 'tabbed' : 'wide'} speed-${settings.speed}`}>
      <header className="top">
        <div className="top-line">
          <strong className="num">
            ラウンド {state.round}/{DEFAULT_DATA.constants.rounds}
          </strong>
          <span>{PHASE_NAME[state.phase]}</span>
          <span className="top-tools">
            <button type="button" className="small" data-ui="reference" onClick={() => setReference(true)}>
              早見表・一覧
            </button>
            <button type="button" className="small" data-ui="settings" aria-expanded={settingsOpen} onClick={() => setSettingsOpen((o) => !o)}>
              設定
            </button>
            <button type="button" className="small" data-ui="exit" onClick={onExit}>
              ロビーへ
            </button>
            {settingsOpen && (
              <span className="settings-menu">
                <label data-ui="sound">
                  <input type="checkbox" checked={settings.sound} onChange={(e) => onSettings({ ...settings, sound: e.target.checked })} />
                  手番の音
                </label>
                <label data-ui="auto-exec">
                  <input type="checkbox" checked={settings.autoExec} onChange={(e) => onSettings({ ...settings, autoExec: e.target.checked })} />
                  実行の場面は自動で実行する(撤回を選ばない)
                </label>
                <button type="button" className="small" data-ui="export" onClick={() => downloadRecord(session.record)}>
                  記録を書き出す
                </button>
                <label>
                  速さ{' '}
                  <select
                    data-ui="speed"
                    value={settings.speed}
                    onChange={(e) => onSettings({ ...settings, speed: e.target.value as Settings['speed'] })}
                  >
                    <option value="normal">標準</option>
                    <option value="fast">速い</option>
                    <option value="none">なし(動きを出さない)</option>
                  </select>
                </label>
              </span>
            )}
          </span>
        </div>
        <Plaques state={state} view={view} setup={setup} clock={clock} now={now} limitMs={SCREEN_CONSTANTS.designTimeLimitSeconds * 1000} />
      </header>

      <main className="main">
        <section className="board-area">
          <BoardView
            state={state}
            view={view}
            data={DEFAULT_DATA}
            active={active}
            targets={targets}
            tips={tips}
            selected={selected}
            onCell={onCell}
            onHover={setHover}
          />
          <div className="cell-info">{info === null ? '区画に触れると、ここに説明が出ます。' : cellInfo(state, view, info, seatName, lift)}</div>
        </section>
        <section className="side">
          <SafetyNet state={state} options={options} onChoose={choose} />
          {tabbed ? (
            <>
              <nav className="tabs">
                {(Object.keys(TAB_NAME) as Tab[]).map((t) => (
                  <button key={t} type="button" data-ui={`tab-${t}`} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>
                    {TAB_NAME[t]}
                    {tabMark[t] && <span className="tab-mark" aria-label="操作できるものがあります" />}
                  </button>
                ))}
              </nav>
              <div className="panel">{panels[tab]}</div>
            </>
          ) : (
            <>
              <div className="panel">
                <h2>{view.viewer >= 0 ? `${seatName(view.viewer)}の場` : '観戦'}</h2>
                {panels.me}
              </div>
              <div className="panel">
                <h2>公募</h2>
                {panels.contracts}
              </div>
              <div className="panel">
                <h2>募集と予告</h2>
                {panels.town}
              </div>
              <div className="panel">
                <h2>ログ</h2>
                {panels.log}
              </div>
            </>
          )}
        </section>
      </main>

      {enlarged !== null && !curtain && (
        <Magnifier
          state={state}
          view={view}
          data={DEFAULT_DATA}
          setup={setup}
          target={enlarged}
          options={options}
          lift={lift}
          liftable={liftable}
          onLift={onLift}
          onChoose={choose}
          onClose={() => setEnlarged(null)}
        />
      )}

      {reference && <ReferenceDialog data={DEFAULT_DATA} state={state} seatName={seatName} onClose={() => setReference(false)} />}

      <TipLayer />

      <Band who={who} whoClass={pending === null ? '' : `seat-bg-${pending.player}`} text={text} slots={slots} history={history} />

      {curtain && (
        <div className="curtain" role="dialog" aria-modal="true">
          <p>{seatName(target)}さんの番です。</p>
          <p className="muted">画面を {seatName(target)}さんに渡してから押してください。</p>
          <button type="button" className="primary" data-target="reveal" onClick={() => setViewer(target)}>
            表示する
          </button>
        </div>
      )}

      {over && showResult && (
        <div className="result" role="dialog" aria-modal="true">
          <div className="result-box">
            <h2>結果</h2>
            <table className="num">
              <thead>
                <tr>
                  <th>順位</th>
                  <th>名前</th>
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
                    <tr key={s.seat} className={isHuman(setup, s.seat) ? 'human' : ''}>
                      <td>{s.rank}</td>
                      <td>{seatName(s.seat)}</td>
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
            <div className="result-buttons">
              <button type="button" data-ui="view-board" onClick={() => setShowResult(false)}>
                盤面を見る
              </button>
              <button type="button" data-ui="replay" onClick={() => onReplay(session.record, setup)}>
                記録を再生する
              </button>
              <button type="button" data-ui="export" onClick={() => downloadRecord(session.record)}>
                記録を書き出す
              </button>
              <button type="button" className="primary" data-ui="new-game" onClick={onExit}>
                ロビーへ
              </button>
            </div>
          </div>
        </div>
      )}
      {over && !showResult && (
        <button type="button" className="back-to-result primary" data-ui="back-to-result" onClick={() => setShowResult(true)}>
          結果に戻る
        </button>
      )}
    </div>
  );
};
