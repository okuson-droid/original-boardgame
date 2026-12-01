// 盤面(SVG)である。画面の持ち主から見てよい情報(viewFor の結果と、その席の重ね図)だけを描く。
// 2本指で拡大・移動でき、+・−・全体のボタンを持つ。
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { GameData } from '../data';
import { cardDef, cellName, neighbors, overlay, type GameState, type PlayerView } from '../game';
import { CategoryIcon, TerrainMark } from './assets/icons';

const CELL = 100;
const MARGIN = 34;

type Props = {
  readonly state: GameState;
  readonly view: PlayerView;
  readonly data: GameData;
  /** 光らせる区画。 */
  readonly active: ReadonlySet<number>;
  /** 区画ごとの、押したときの手(data-target に載せる)。 */
  readonly targets: ReadonlyMap<number, string>;
  /** 区画ごとの吹き出しの文。 */
  readonly tips: ReadonlyMap<number, string>;
  readonly selected: number | null;
  readonly onCell: (cell: number) => void;
  readonly onHover: (cell: number | null) => void;
};

type Zoom = { readonly scale: number; readonly cx: number; readonly cy: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const BoardView = ({ state, view, data, active, targets, tips, selected, onCell, onHover }: Props) => {
  const { size, terrain } = view.board;
  const full = size * CELL + MARGIN;
  const [zoom, setZoom] = useState<Zoom>({ scale: 1, cx: (size * CELL) / 2, cy: (size * CELL) / 2 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number; moved: boolean; last: { x: number; y: number } | null }>({
    dist: 0,
    scale: 1,
    moved: false,
    last: null,
  });
  const svgRef = useRef<SVGSVGElement>(null);

  const span = full / zoom.scale;
  const vx = zoom.scale === 1 ? -MARGIN : clamp(zoom.cx - span / 2, -MARGIN, size * CELL - span);
  const vy = zoom.scale === 1 ? -MARGIN : clamp(zoom.cy - span / 2, -MARGIN, size * CELL - span);
  const setScale = (scale: number) => setZoom((z) => ({ ...z, scale: clamp(scale, 1, 3) }));

  const unitsPerPixel = () => span / (svgRef.current?.getBoundingClientRect().width || 1);

  const onPointerDown = (e: ReactPointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && pts[0] !== undefined && pts[1] !== undefined) {
      gesture.current = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), scale: zoom.scale, moved: true, last: null };
    } else if (pts.length === 1) {
      gesture.current = { ...gesture.current, moved: false, last: { x: e.clientX, y: e.clientY } };
    }
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2 && pts[0] !== undefined && pts[1] !== undefined && gesture.current.dist > 0) {
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      setScale((gesture.current.scale * d) / gesture.current.dist);
      return;
    }
    const last = gesture.current.last;
    if (pts.length === 1 && last !== null && zoom.scale > 1) {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      if (!gesture.current.moved && Math.hypot(dx, dy) < 8) return;
      gesture.current.moved = true;
      gesture.current.last = { x: e.clientX, y: e.clientY };
      const k = unitsPerPixel();
      setZoom((z) => ({ ...z, cx: z.cx - dx * k, cy: z.cy - dy * k }));
    }
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) gesture.current.dist = 0;
  };

  // 自分の重ね図(図面と設計中の建物)。
  const marks = new Map<number, { category: string | null; road: boolean; order: number | null; progress: string | null }>();
  const skipped = new Set<number>();
  if (view.self !== null) {
    for (const entry of overlay(state, view.viewer)) {
      if (entry.cell === null) continue;
      if (!entry.applied) {
        if (entry.source === 'plan') skipped.add(entry.cell);
        continue;
      }
      const index = view.self.plan.findIndex((p) => p.id === entry.itemId);
      const planItem = view.self.plan[index];
      const draft = view.self.drafts.find((d) => d.id === entry.itemId);
      if (planItem?.kind === 'road') marks.set(entry.cell, { category: null, road: true, order: index + 1, progress: null });
      else if (planItem?.kind === 'building') {
        marks.set(entry.cell, { category: cardDef(data, planItem.cardId).category, road: false, order: index + 1, progress: null });
      } else if (draft !== undefined) {
        const def = cardDef(data, draft.cardId);
        marks.set(entry.cell, { category: def.category, road: false, order: null, progress: `${draft.progress}/${def.actions}` });
      }
    }
  }

  const connects = (cell: number) => {
    const s = view.city[cell];
    return s?.kind === 'road' || s?.kind === 'bridge' || terrain[cell] === 'station';
  };

  const cells = [];
  for (let cell = 0; cell < size * size; cell += 1) {
    const row = Math.floor(cell / size);
    const col = cell % size;
    const t = terrain[cell] ?? 'plain';
    const s = view.city[cell];
    const mark = marks.get(cell);
    const target = targets.get(cell);
    let body = null;
    if (s?.kind === 'road' || s?.kind === 'bridge') {
      const dirs = neighbors(cell, size).filter(connects);
      const lines = dirs.map((n) => {
        const dr = Math.floor(n / size) - row;
        const dc = (n % size) - col;
        return <line key={n} x1={50} y1={50} x2={50 + dc * 50} y2={50 + dr * 50} />;
      });
      body = (
        <g className={`road seat-stroke-${s.owner}`} strokeWidth={22} strokeLinecap="round">
          {lines.length === 0 ? <line x1={26} y1={50} x2={74} y2={50} /> : lines}
          <circle cx={50} cy={50} r={11} className={`seat-fill-${s.owner}`} stroke="none" />
          {s.kind === 'bridge' && (
            <g className="bridge-rail" strokeWidth={4}>
              <line x1={14} y1={30} x2={86} y2={30} />
              <line x1={14} y1={70} x2={86} y2={70} />
            </g>
          )}
        </g>
      );
    } else if (s?.kind === 'building') {
      const def = cardDef(data, s.cardId);
      const capacity = def.capacity?.count ?? 0;
      body = (
        <g>
          <rect x={10} y={10} width={80} height={80} rx={12} className={`seat-fill-${s.owner}`} />
          <CategoryIcon category={def.category} x={28} y={capacity > 0 ? 16 : 26} size={44} color="#fff" />
          {Array.from({ length: capacity }, (_, i) => (
            <circle
              key={i}
              cx={50 + (i - (capacity - 1) / 2) * 14}
              cy={76}
              r={5}
              fill={i < s.tenants.length ? '#fff' : 'none'}
              stroke="#fff"
              strokeWidth={2}
            />
          ))}
        </g>
      );
    } else if (mark !== undefined) {
      body = (
        <g className={`plan seat-stroke-${view.viewer}`}>
          <rect x={12} y={12} width={76} height={76} rx={10} fill="var(--plan-bg)" strokeWidth={4} strokeDasharray={mark.progress === null ? '10 6' : '3 6'} />
          {mark.road && <line x1={28} y1={50} x2={72} y2={50} strokeWidth={10} strokeLinecap="round" strokeDasharray="12 8" />}
          {mark.category !== null && <CategoryIcon category={mark.category as never} x={30} y={24} size={40} color="var(--viewer-color)" />}
          {mark.order !== null && (
            <text x={80} y={30} className="plan-order" textAnchor="end">
              {mark.order}
            </text>
          )}
          {mark.progress !== null && (
            <text x={50} y={84} className="plan-progress" textAnchor="middle">
              {mark.progress}
            </text>
          )}
        </g>
      );
    }
    cells.push(
      <g
        key={cell}
        transform={`translate(${col * CELL} ${row * CELL})`}
        className={`cell ${active.has(cell) ? 'active' : ''} ${selected === cell ? 'selected' : ''}`}
        data-target={target}
        data-cell={cellName(cell, size)}
        data-tip={tips.get(cell)}
        role="button"
        aria-label={cellName(cell, size)}
        onClick={() => {
          if (gesture.current.moved) return;
          onCell(cell);
        }}
        onMouseEnter={() => onHover(cell)}
        onMouseLeave={() => onHover(null)}
      >
        <rect width={CELL} height={CELL} className={`terrain t-${t}`} />
        <TerrainMark terrain={t} />
        {body}
        {skipped.has(cell) && (
          <g className="skipped">
            <circle cx={80} cy={20} r={14} />
            <text x={80} y={26} textAnchor="middle">
              !
            </text>
          </g>
        )}
        {active.has(cell) && <rect x={4} y={4} width={92} height={92} rx={8} className="active-ring" />}
        {selected === cell && <rect x={2} y={2} width={96} height={96} rx={8} className="selected-ring" />}
      </g>,
    );
  }

  return (
    <div className="board-frame">
      <svg
        ref={svgRef}
        className="board-svg"
        viewBox={`${vx} ${vy} ${span} ${span}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{ ['--viewer-color' as string]: `var(--seat${view.viewer < 0 ? 0 : view.viewer})` }}
      >
        <g className="axis">
          {Array.from({ length: size }, (_, i) => (
            <text key={`c${i}`} x={i * CELL + 50} y={-10} textAnchor="middle">
              {i + 1}
            </text>
          ))}
          {Array.from({ length: size }, (_, i) => (
            <text key={`r${i}`} x={-17} y={i * CELL + 60} textAnchor="middle">
              {'abcdefghijklmnopqrstuvwxyz'[i]}
            </text>
          ))}
        </g>
        <g className="cells">{cells}</g>
      </svg>
      <div className="zoom-buttons">
        <button type="button" data-ui="zoom-in" aria-label="拡大" onClick={() => setScale(zoom.scale + 0.5)}>
          ＋
        </button>
        <button type="button" data-ui="zoom-out" aria-label="縮小" onClick={() => setScale(zoom.scale - 0.5)}>
          −
        </button>
        <button type="button" data-ui="zoom-all" onClick={() => setZoom({ scale: 1, cx: (size * CELL) / 2, cy: (size * CELL) / 2 })}>
          全体
        </button>
      </div>
    </div>
  );
};
