// 拡大の表示である。カード・入居者・公募を大きく出す。幕を掛けないので、表示中も盤面の光る区画を押せる。
// 拡大した物に当たる手(持ち上げ・公募に応じる)は、ここからも選べる。
import type { GameData } from '../data';
import { TENANT_TYPE_NAME, contractDef, contractStatus, labelOf, tenantDef, type GameState, type PlayerView } from '../game';
import { liftKey, sameLift, type Lift } from './gestures';
import { Icon } from './assets/icons';
import { CardFace, Rent, type Enlarged } from './Panels';
import type { GameSetup } from './session';

type Props = {
  readonly state: GameState;
  readonly view: PlayerView;
  readonly data: GameData;
  readonly setup: GameSetup;
  readonly target: Enlarged;
  readonly options: readonly string[];
  readonly lift: Lift | null;
  readonly liftable: readonly Lift[];
  readonly onLift: (lift: Lift) => void;
  readonly onChoose: (option: string) => void;
  readonly onClose: () => void;
};

export const Magnifier = ({ state, view, data, setup, target, options, lift, liftable, onLift, onChoose, onClose }: Props) => {
  let body = null;
  let action = null;
  if (target.kind === 'card') {
    // 自分の手札にない物(取り消し・建った後)は出さない。他の席の手札は拡大できない。
    if (view.self === null || !view.self.hand.includes(target.id)) return null;
    body = <CardFace data={data} cardId={target.id} />;
    const l: Lift = { type: 'card', id: target.id };
    if (liftable.some((x) => sameLift(x, l))) {
      action = (
        <button type="button" className="primary" data-target={liftKey(l)} onClick={() => onLift(l)}>
          {sameLift(lift, l) ? '持ち上げをやめる' : '盤面に描く'}
        </button>
      );
    }
  } else if (target.kind === 'tenant') {
    if (!view.recruit.includes(target.id) && !view.preview.includes(target.id)) return null;
    const def = tenantDef(data, target.id);
    body = (
      <>
        <div className="card-title">{def.name}</div>
        <div className="card-grammar">
          <Icon name={`tenant-${def.tenantType}`} size={18} title={TENANT_TYPE_NAME[def.tenantType]} /> {TENANT_TYPE_NAME[def.tenantType]} <Rent value={def.rent} />
        </div>
        <div className="card-text">[好み] {def.preference.text}</div>
        {view.preview.includes(target.id) && <div className="muted">予告です。次の収入フェイズで募集に入ります。</div>}
      </>
    );
    const l: Lift = { type: 'tenant', id: target.id };
    if (liftable.some((x) => sameLift(x, l))) {
      action = (
        <button type="button" className="primary" data-target={liftKey(l)} onClick={() => onLift(l)}>
          {sameLift(lift, l) ? '持ち上げをやめる' : '迎える建物を選ぶ'}
        </button>
      );
    }
  } else {
    const def = contractDef(data, target.id);
    const status = view.viewer < 0 ? undefined : contractStatus(state, view.viewer).find((c) => c.key === target.id);
    body = (
      <>
        <div className="card-title">
          {def.name}({data.constants.contractPoints}点)
        </div>
        <div className="card-text">{def.text}</div>
        {status !== undefined && (
          <div className="muted">
            {status.owner !== null
              ? `${setup.seats[status.owner]?.name ?? `席${status.owner}`}が取得`
              : status.satisfied
                ? '重ね図で達成しています'
                : `重ね図では、あと: ${status.detail}`}
          </div>
        )}
      </>
    );
    const option = `contract:${target.id}`;
    if (options.includes(option)) {
      action = (
        <button type="button" className="primary" data-target={option} title={labelOf(state, option)} onClick={() => onChoose(option)}>
          この公募に応じる
        </button>
      );
    }
  }
  return (
    <aside className="magnifier" aria-label="拡大">
      <div className="magnifier-body">{body}</div>
      <div className="magnifier-buttons">
        {action}
        <button type="button" className="small" data-ui="enlarge-close" onClick={onClose}>
          閉じる
        </button>
      </div>
    </aside>
  );
};
