// 盤面と札の図案である。図案は src/ui/assets/icons/*.svg(styleguide.md 6章)。共通の規格: viewBox 0 0 24 24、線の幅 2、
// 色は呼び出し側が currentColor で与える。地形の模様だけは区画の座標(0 0 100 100)でここに描く。
import type { Category } from '../../data';

/** 図案の一覧。src/ui/assets/icons/*.svg を読み、path の d を取り出す(styleguide.md 6章)。 */
const FILES = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

type IconDef = { readonly paths: readonly string[]; readonly fill: boolean };

export const ICONS: Readonly<Record<string, IconDef>> = Object.fromEntries(
  Object.entries(FILES).map(([file, text]) => {
    const name = file.replace(/^.*\/(.+)\.svg$/, '$1');
    const paths = [...text.matchAll(/\sd="([^"]+)"/g)].map((m) => m[1] ?? '');
    return [name, { paths, fill: /data-fill="true"/.test(text) }];
  }),
);

export type IconName = string;

const iconDef = (name: IconName): IconDef => ICONS[name] ?? { paths: [], fill: false };

type GroupProps = { readonly name: IconName; readonly x?: number; readonly y?: number; readonly size?: number; readonly color?: string };

/** 図案を SVG の中に置く(盤面など)。 */
export const IconGroup = ({ name, x = 0, y = 0, size = 24, color = 'currentColor' }: GroupProps) => {
  const def = iconDef(name);
  return (
    <g
      transform={`translate(${x} ${y}) scale(${size / 24})`}
      fill={def.fill ? color : 'none'}
      stroke={color}
      strokeWidth={def.fill ? 0 : 2}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {def.paths.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </g>
  );
};

/** 図案を文中に置く。title を渡すと読み上げの名前になる。 */
export const Icon = ({ name, size = 18, title, className }: { readonly name: IconName; readonly size?: number; readonly title?: string; readonly className?: string }) => (
  <svg
    className={`icon ${className ?? ''}`}
    viewBox="0 0 24 24"
    width={size}
    height={size}
    role={title === undefined ? undefined : 'img'}
    aria-hidden={title === undefined ? true : undefined}
    aria-label={title}
  >
    {title !== undefined && <title>{title}</title>}
    <IconGroup name={name} />
  </svg>
);

/** 系統の図案を、SVG の中に置く。 */
export const CategoryIcon = ({ category, x = 0, y = 0, size = 24, color = 'currentColor' }: Omit<GroupProps, 'name'> & { readonly category: Category }) => (
  <IconGroup name={`category-${category}`} x={x} y={y} size={size} color={color} />
);

/** 系統の図案を、文中の小さな図として置く。 */
export const CategoryBadge = ({ category, title }: { readonly category: Category; readonly title: string }) => (
  <svg className={`badge cat-${category}`} viewBox="0 0 24 24" width="20" height="20" role="img" aria-label={title}>
    <title>{title}</title>
    <CategoryIcon category={category} />
  </svg>
);

/** 席の印(styleguide.md 2.1)。色だけに頼らずに席を見分ける。 */
export const SeatMark = ({ seat, size = 12 }: { readonly seat: number; readonly size?: number }) => (
  <Icon name={`seat-${seat}`} size={size} className="seat-mark" />
);

/** 地形の模様(区画の大きさ 100 の座標で描く)。 */
export const TerrainMark = ({ terrain }: { readonly terrain: string }) => {
  switch (terrain) {
    case 'river':
      return (
        <g className="mark-river" fill="none" strokeWidth={4}>
          <path d="M10 38 Q22 28 34 38 T58 38 T82 38 T94 34" />
          <path d="M6 66 Q18 56 30 66 T54 66 T78 66 T94 62" />
        </g>
      );
    case 'hill':
      return (
        <g className="mark-hill" fill="none" strokeWidth={3}>
          <path d="M14 78 Q50 30 86 78" />
          <path d="M30 78 Q50 52 70 78" />
        </g>
      );
    case 'monument':
      return (
        <g className="mark-monument" fill="none" strokeWidth={5} strokeLinecap="round">
          <path d="M22 32 Q50 24 78 32 M28 44 H72 M36 32 V80 M64 32 V80" />
        </g>
      );
    case 'station':
      return (
        <g className="mark-station" fill="none" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round">
          <rect x={26} y={20} width={48} height={44} rx={8} />
          <path d="M26 46 H74 M38 64 L30 80 M62 64 L70 80" />
          <circle cx={38} cy={55} r={2} />
          <circle cx={62} cy={55} r={2} />
        </g>
      );
    default:
      return null;
  }
};

/** 拡大の図案(虫めがね)。 */
export const ZoomIcon = () => <Icon name="zoom" size={18} />;
