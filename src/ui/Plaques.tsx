// プレイヤーの札(上部)である。公開情報(viewFor の players)と、いま終わった場合の得点(公開情報から計算できる)を出す。
import { scoreNow, type GameState, type PlayerView } from '../game';
import type { GameSetup } from './session';

type Props = { readonly state: GameState; readonly view: PlayerView; readonly setup: GameSetup };

export const Plaques = ({ state, view, setup }: Props) => (
  <div className="plaques">
    {view.order.map((seat, i) => {
      const p = view.players[seat];
      if (p === undefined) return null;
      const config = setup.seats[seat];
      const buildings = view.city.filter((s) => s?.kind === 'building' && s.owner === seat).length;
      const turn = view.pending?.player === seat;
      return (
        <div key={seat} className={`plaque seat-bg-${seat} ${turn ? 'turn' : ''} ${seat === view.viewer ? 'viewer' : ''}`}>
          <div className="plaque-head">
            <span className="plaque-order">{i + 1}</span>
            <span className="plaque-name">{config?.name ?? `席${seat}`}</span>
            {turn && <span className="tag">手番</span>}
            {p.declared === true && <span className="tag">着工</span>}
          </div>
          <div className="plaque-stats num">
            <span title="資金">資金 {p.money}</span>
            <span title="いま終わった場合の得点">得点 {scoreNow(state, seat).total}</span>
            <span className="wide" title="手札・図面・設計中">
              札{p.handCount}・図{p.planCount}・設{p.draftCount}
            </span>
            <span className="wide" title="建物・得た公募">
              建{buildings}・公募{p.contracts.length}
            </span>
          </div>
        </div>
      );
    })}
  </div>
);
