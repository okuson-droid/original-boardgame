// 記録の再生の画面である(ui_design.md 4.5)。局面は索引(replay.ts)から取り、ゲームの状態を変えない。
// 視点は「全員」(公開情報だけ)か、1人に固定(その席の手札・図面も出す)。
import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_DATA, PHASE_NAME, displayEvents, eventText, finalScores, viewFor } from '../game';
import { BoardView } from './BoardView';
import { downloadRecord } from './files';
import { ContractsPanel, LogPanel, MyPanel, TownPanel, type LogLine } from './Panels';
import { Plaques } from './Plaques';
import { nextRound, prevRound, stateAt, turnMoves, type ReplayIndex } from './replay';
import type { GameSetup } from './session';
import type { Settings } from './settings';
import { TipLayer } from './Tooltip';
import { useMedia } from './useMedia';

type Props = {
  readonly index: ReplayIndex;
  /** 席の名前と人/AI(画面の対局から開いたとき)。ファイルから読んだときは null。 */
  readonly setup: GameSetup | null;
  readonly settings: Settings;
  readonly onClose: () => void;
  /** k 手の後の局面から、ローカルの対局として続ける。humanSeat はその対局で人が持つ席。 */
  readonly onPlayFrom: (k: number, humanSeat: number) => void;
};

const AUTO_MS = { none: 50, fast: 200, normal: 700 } as const;

const noop = () => undefined;

export const ReplayView = ({ index, setup, settings, onClose, onPlayFrom }: Props) => {
  const players = index.record.config.players;
  const names = useMemo<GameSetup>(
    () =>
      setup ?? {
        players,
        seed: index.record.seed,
        seats: Array.from({ length: players }, (_, i) => ({ kind: 'human' as const, name: `席${i}`, profile: null })),
      },
    [index.record.seed, players, setup],
  );
  const [k, setK] = useState(index.playable);
  const [viewer, setViewer] = useState(-1);
  const [auto, setAuto] = useState(false);
  const tabbed = useMedia('(max-width: 899px), (max-height: 520px)');
  const state = useMemo(() => stateAt(index, k), [index, k]);
  const view = viewFor(state, viewer);
  const seatName = (s: number) => names.seats[s]?.name ?? `席${s}`;
  const go = (n: number) => setK(Math.max(0, Math.min(index.playable, n)));

  useEffect(() => {
    if (!auto) return undefined;
    if (k >= index.playable) {
      setAuto(false);
      return undefined;
    }
    const t = window.setTimeout(() => setK((n) => n + 1), AUTO_MS[settings.speed]);
    return () => window.clearTimeout(t);
  }, [auto, index.playable, k, settings.speed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'ArrowLeft') setK((n) => Math.max(0, n - 1));
      else if (e.key === 'ArrowRight') setK((n) => Math.min(index.playable, n + 1));
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index.playable]);

  const lines = useMemo((): LogLine[] => {
    const rename = (text: string) => text.replace(/席(\d+)/g, (m, d: string) => names.seats[Number(d)]?.name ?? m);
    const out: LogLine[] = [];
    for (let i = 0; i <= k; i += 1) {
      const visible = (index.events[i] ?? []).filter((e) => e.visibleTo === 'all' || e.visibleTo === viewer);
      displayEvents(visible, viewer).forEach((e, j) => {
        const text = eventText(DEFAULT_DATA, state.board.size, e);
        out.push({ key: `${i}-${j}`, seat: 'seat' in e ? e.seat : null, text: rename(text), heading: text.startsWith('──') });
      });
    }
    return out;
  }, [index.events, k, names, state.board.size, viewer]);

  const turn = useMemo(() => turnMoves(index, k, viewer), [index, k, viewer]);
  const common = {
    state,
    view,
    data: DEFAULT_DATA,
    setup: names,
    options: [],
    lift: null,
    liftable: [],
    onLift: noop,
    onChoose: noop,
    onEnlarge: noop,
  };
  const over = state.phase === 'over';

  return (
    <div className={`game replay ${tabbed ? 'tabbed' : 'wide'}`}>
      <header className="top">
        <div className="top-line">
          <strong>記録の再生</strong>
          <span className="num">
            {k}/{index.playable}手・ラウンド {state.round}・{PHASE_NAME[state.phase]}
          </span>
          <span className="top-tools">
            <label>
              視点{' '}
              <select data-ui="replay-viewer" value={viewer} onChange={(e) => setViewer(Number(e.target.value))}>
                <option value={-1}>全員(公開情報だけ)</option>
                {names.seats.map((s, i) => (
                  <option key={i} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="small" data-ui="replay-export" onClick={() => downloadRecord(index.record)}>
              書き出す
            </button>
            <button type="button" className="small" data-ui="replay-close" onClick={onClose}>
              閉じる
            </button>
          </span>
        </div>
        {(!index.versionMatches || index.stopReason !== null) && (
          <div className="replay-warning" role="alert">
            {!index.versionMatches && <div>この記録は、いまと違う版のデータ({index.record.dataVersion})で遊ばれたものです。いまのデータで再生できるところまで再生します。</div>}
            {index.stopReason !== null && (
              <div>
                {index.record.moves.length}手のうち {index.playable}手まで再生しました。{index.stopReason}
              </div>
            )}
          </div>
        )}
        <Plaques state={state} view={view} setup={names} />
      </header>

      <main className="main">
        <section className="board-area">
          <BoardView state={state} view={view} data={DEFAULT_DATA} active={new Set()} targets={new Map()} tips={new Map()} selected={null} onCell={noop} onHover={noop} />
        </section>
        <section className="side">
          <div className="panel">
            <h2>この手番の行動</h2>
            {turn.length === 0 ? (
              <p className="muted">まだ手がありません。</p>
            ) : (
              <ol className="turn-moves">
                {turn.map((m) => (
                  <li key={m.k} className={m.k === k ? 'current' : ''}>
                    <button type="button" className="link" data-ui="replay-jump" onClick={() => go(m.k)}>
                      {m.k}手目 {seatName(m.seat)}: {m.label}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {over && (
            <div className="panel">
              <h2>最終得点</h2>
              <ol>
                {[...finalScores(state)]
                  .sort((a, b) => a.rank - b.rank)
                  .map((s) => (
                    <li key={s.seat} className="num">
                      {seatName(s.seat)} {s.total}点(建物{s.buildings}・住宅{s.houseBonus}・道{s.roads}・公募{s.contracts}・資金{s.money})
                    </li>
                  ))}
              </ol>
            </div>
          )}
          {viewer >= 0 && (
            <div className="panel">
              <h2>{seatName(viewer)}の手札と図面</h2>
              <MyPanel {...common} />
            </div>
          )}
          <div className="panel">
            <h2>公募</h2>
            <ContractsPanel {...common} />
          </div>
          <div className="panel">
            <h2>募集と予告</h2>
            <TownPanel {...common} />
          </div>
          <div className="panel">
            <h2>ログ</h2>
            <LogPanel lines={lines} setup={names} />
          </div>
        </section>
      </main>

      <footer className="band replay-band">
        <div className="replay-controls">
          <button type="button" className="band-slot" data-ui="replay-first" onClick={() => go(0)}>
            最初へ
          </button>
          <button type="button" className="band-slot" data-ui="replay-prev-round" onClick={() => go(prevRound(index, k))}>
            前のラウンド
          </button>
          <button type="button" className="band-slot" data-ui="replay-prev" onClick={() => go(k - 1)}>
            1手戻る
          </button>
          <button type="button" className="band-slot primary" data-ui="replay-auto" onClick={() => setAuto((a) => !a)}>
            {auto ? '止める' : '自動で進める'}
          </button>
          <button type="button" className="band-slot" data-ui="replay-next" onClick={() => go(k + 1)}>
            1手進む
          </button>
          <button type="button" className="band-slot" data-ui="replay-next-round" onClick={() => go(nextRound(index, k))}>
            次のラウンド
          </button>
          <button type="button" className="band-slot" data-ui="replay-last" onClick={() => go(index.playable)}>
            最後へ
          </button>
        </div>
        <div className="replay-seek">
          <input
            type="range"
            data-ui="replay-slider"
            min={0}
            max={index.playable}
            value={k}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="手数"
          />
          <input
            className="num"
            type="number"
            data-ui="replay-move"
            min={0}
            max={index.playable}
            value={k}
            onChange={(e) => go(Number(e.target.value))}
            aria-label="手数を入れて移る"
          />
          <button
            type="button"
            className="band-slot"
            data-ui="replay-play-from"
            disabled={over}
            onClick={() => onPlayFrom(k, viewer >= 0 ? viewer : 0)}
            title={over ? '終局した局面からは遊べません' : undefined}
         >
            この局面から遊ぶ
          </button>
        </div>
      </footer>
      <TipLayer />
    </div>
  );
};
