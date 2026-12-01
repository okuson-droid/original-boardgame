// 盤面と札の図案である。共通の規格: viewBox 0 0 24 24、線の幅 2、色は呼び出し側が currentColor で与える。
// styleguide.md がまだないので仮の様式である(decisions.md I-033)。図案の識別子は用語(src/data の系統のキー)に合わせる。
import type { Category } from '../../data';

type IconProps = { readonly x?: number; readonly y?: number; readonly size?: number; readonly color?: string };

const PATHS: Readonly<Record<Category, string>> = {
  // 住宅: 切妻の家。
  house: 'M3 11 L12 3 L21 11 M5 9.5 V21 H19 V9.5 M10 21 V15 H14 V21',
  // 店: 日よけのある店先。
  shop: 'M3 9 L5 4 H19 L21 9 Z M3 9 Q5.25 12 7.5 9 Q9.75 12 12 9 Q14.25 12 16.5 9 Q18.75 12 21 9 M5 11 V21 H19 V11 M9 21 V15 H15 V21',
  // 工場: のこぎり屋根と煙突。
  factory: 'M3 21 V11 L8 14 V11 L13 14 V11 L18 14 V4 H21 V21 Z M7 18 H9 M12 18 H14',
  // 公共: 木(公園・広場など)。
  public: 'M12 3 C7 3 5 7 6 10 C3 11 4 16 8 16 H16 C20 16 21 11 18 10 C19 7 17 3 12 3 Z M12 16 V21 M9 21 H15',
};

/** 系統の図案を、SVG の中に置く。 */
export const CategoryIcon = ({ category, x = 0, y = 0, size = 24, color = 'currentColor' }: IconProps & { readonly category: Category }) => (
  <g transform={`translate(${x} ${y}) scale(${size / 24})`} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
    <path d={PATHS[category]} />
  </g>
);

/** 系統の図案を、文中の小さな図として置く。 */
export const CategoryBadge = ({ category, title }: { readonly category: Category; readonly title: string }) => (
  <svg className={`badge cat-${category}`} viewBox="0 0 24 24" width="20" height="20" role="img" aria-label={title}>
    <title>{title}</title>
    <CategoryIcon category={category} />
  </svg>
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
export const ZoomIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
    <circle cx="10" cy="10" r="6" />
    <path d="M14.5 14.5 L20 20 M10 7 V13 M7 10 H13" />
  </svg>
);
