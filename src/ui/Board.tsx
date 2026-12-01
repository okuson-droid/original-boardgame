// 盤面の表示である。人の席から見てよい情報(viewFor の結果と、自分の重ね図)だけを描く。
import type { GameData } from '../data';
import { cellName, overlay, type GameState, type PlayerView } from '../game';
import { cardDef } from '../../tools/play/text';
import { CATEGORY_GLYPH, SEAT_CLASS } from './names';

type Props = {
  readonly state: GameState;
  readonly view: PlayerView;
  readonly data: GameData;
  /** 押せる区画(選択肢がある区画)。 */
  readonly active: ReadonlySet<number>;
  readonly selected: number | null;
  readonly onSelect: (cell: number) => void;
};

const TERRAIN_CLASS = { plain: 't-plain', river: 't-river', hill: 't-hill', monument: 't-monument', station: 't-station' } as const;

export const Board = ({ state, view, data, active, selected, onSelect }: Props) => {
  const { size, terrain } = view.board;
  const marks = new Map<number, { text: string; draft: boolean }>();
  if (view.self !== null) {
    for (const entry of overlay(state, view.viewer)) {
      if (!entry.applied || entry.cell === null) continue;
      const planItem = view.self.plan.find((p) => p.id === entry.itemId);
      const draft = view.self.drafts.find((d) => d.id === entry.itemId);
      if (planItem?.kind === 'road') marks.set(entry.cell, { text: terrain[entry.cell] === 'river' ? '橋' : '道', draft: false });
      else if (planItem?.kind === 'building') marks.set(entry.cell, { text: CATEGORY_GLYPH[cardDef(data, planItem.cardId).category], draft: false });
      else if (draft !== undefined) marks.set(entry.cell, { text: CATEGORY_GLYPH[cardDef(data, draft.cardId).category], draft: true });
    }
  }
  const cells = [];
  for (let cell = 0; cell < size * size; cell += 1) {
    const t = terrain[cell] ?? 'plain';
    const s = view.city[cell];
    const mark = marks.get(cell);
    const classes = ['cell', TERRAIN_CLASS[t]];
    if (active.has(cell)) classes.push('active');
    if (selected === cell) classes.push('selected');
    let body = null;
    if (s !== null && s !== undefined) {
      if (s.kind === 'building') {
        const def = cardDef(data, s.cardId);
        const capacity = def.capacity?.count ?? 0;
        body = (
          <span className={`piece building ${SEAT_CLASS[s.owner] ?? ''}`}>
            <span className="glyph">{CATEGORY_GLYPH[def.category]}</span>
            {capacity > 0 && <span className="occupancy">{`${s.tenants.length}/${capacity}`}</span>}
          </span>
        );
      } else {
        body = <span className={`piece road ${SEAT_CLASS[s.owner] ?? ''}`}>{s.kind === 'bridge' ? '橋' : ''}</span>;
      }
    } else if (mark !== undefined) {
      body = <span className={`piece plan ${mark.draft ? 'draft' : ''}`}>{mark.draft ? `?${mark.text}` : mark.text}</span>;
    } else if (t === 'station') {
      body = <span className="terrain-label">駅</span>;
    } else if (t === 'monument') {
      body = <span className="terrain-label">史</span>;
    }
    cells.push(
      <button
        key={cell}
        type="button"
        className={classes.join(' ')}
        onClick={() => onSelect(cell)}
        aria-label={cellName(cell, size)}
        title={cellName(cell, size)}
      >
        {body}
      </button>,
    );
  }
  return (
    <div className="board-wrap">
      <div className="board-cols" style={{ gridTemplateColumns: `1.2em repeat(${size}, 1fr)` }}>
        <span />
        {Array.from({ length: size }, (_, i) => (
          <span key={i}>{i + 1}</span>
        ))}
      </div>
      <div className="board-body">
        <div className="board-rows" style={{ gridTemplateRows: `repeat(${size}, 1fr)` }}>
          {Array.from({ length: size }, (_, i) => (
            <span key={i}>{'abcdefghijklmnopqrstuvwxyz'[i]}</span>
          ))}
        </div>
        <div className="board" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
          {cells}
        </div>
      </div>
    </div>
  );
};
