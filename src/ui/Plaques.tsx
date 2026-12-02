// プレイヤーの札(上部)である。公開情報(viewFor の players)と、いま終わった場合の得点(公開情報から計算できる)、
// 思考時間と、設計フェイズの制限時間の残り(表示だけ。ui_design.md Q2)を出す。
import { scoreNow, type GameState, type PlayerView } from '../game';
import { SeatMark } from './assets/icons';
import { designRemaining, formatDuration, thinkingTime, type Clock } from './clock';
import type { GameSetup } from './session';

type Props = {
  readonly state: GameState;
  readonly view: PlayerView;
  readonly setup: GameSetup;
  /** 思考時間と制限時間。再生の画面では持たない。 */
  readonly clock?: Clock;
  readonly now?: number;
  readonly limitMs?: number;
};

export const Plaques = ({ state, view, setup, clock, now = 0, limitMs = 0 }: Props) => (
  <div className="plaques">
    {view.order.map((seat, i) => {
      const p = view.players[seat];
      if (p === undefined) return null;
      const config = setup.seats[seat];
      const buildings = view.city.filter((s) => s?.kind === 'building' && s.owner === seat).length;
      const turn = view.pending?.player === seat;
      const score = scoreNow(state, seat);
      const remaining = clock !== undefined && config?.kind === 'human' && turn ? designRemaining(clock, seat, now, limitMs) : null;
      return (
        <div key={seat} className={`plaque seat-bg-${seat} ${turn ? 'turn' : ''} ${seat === view.viewer ? 'viewer' : ''}`}>
          <div className="plaque-head">
            <span className="plaque-order" data-tip={`受付順 ${i + 1}番目`}>
              {i + 1}
            </span>
            <SeatMark seat={seat} size={12} />
            <span className="plaque-name">{config?.name ?? `席${seat}`}</span>
            {turn && <span className="tag">手番</span>}
            {p.declared === true && <span className="tag">着工</span>}
          </div>
          <div className="plaque-stats num">
            {remaining !== null && (
              <span className={`timer ${remaining < 0 ? 'late' : ''}`} data-tip="設計フェイズの制限時間(目安)。過ぎても自動では終わりません">
                {remaining < 0 ? `超過 ${formatDuration(-remaining)}` : `残り ${formatDuration(remaining)}`}
              </span>
            )}
            <span data-tip={`資金 ${p.money}`}>資金 {p.money}</span>
            <span data-tip={`いま終わった場合: 建物${score.buildings}・住宅${score.houseBonus}・道${score.roads}・公募${score.contracts}・資金${score.money}`}>
              得点 {score.total}
            </span>
            <span className="wide" data-tip={`手札 ${p.handCount}枚・図面 ${p.planCount}件・設計中 ${p.draftCount}件`}>
              札{p.handCount}・図{p.planCount}・設{p.draftCount}
            </span>
            <span className="wide" data-tip={`建物 ${buildings}・得た公募 ${p.contracts.length}件`}>
              建{buildings}・公募{p.contracts.length}
            </span>
            {clock !== undefined && (
              <span className="wide" data-tip="思考時間(その人の選択を待っていた時間の合計)">
                考 {formatDuration(thinkingTime(clock, seat, now))}
              </span>
            )}
          </div>
        </div>
      );
    })}
  </div>
);
