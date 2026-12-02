// アイコンの見本(styleguide.md 6章)。URL の #icons で開く。src/ui/assets/icons/ の図案をすべて、名前と意味とともに並べる。
import { CATEGORY_NAME, TENANT_TYPE_NAME, TRAIT_NAME } from '../game';
import type { Category, TenantType, Trait } from '../data';
import { ICONS, Icon } from './assets/icons';

const TERRAIN: Readonly<Record<string, string>> = { river: '川', hill: '丘', monument: '史跡', station: '駅' };
const OTHER: Readonly<Record<string, string>> = {
  money: '資金(支払いは四角の枠、獲得は丸の塗り)',
  points: '得点(終局時)',
  income: '毎ラウンド(収入・家賃)',
  action: '行動数・行動力',
  zoom: '拡大',
};

/** 図案の意味。識別子の前半で種類を分ける。 */
export const iconMeaning = (name: string): string => {
  const [kind, key = ''] = name.split(/-(.*)/s);
  switch (kind) {
    case 'category':
      return `系統: ${CATEGORY_NAME[key as Category] ?? key}`;
    case 'trait':
      return `特性: ${TRAIT_NAME[key as Trait] ?? key}`;
    case 'tenant':
      return `入居者の種類: ${TENANT_TYPE_NAME[key as TenantType] ?? key}`;
    case 'terrain':
      return `地形: ${TERRAIN[key] ?? key}`;
    case 'seat':
      return `席${key}の印`;
    default:
      return OTHER[name] ?? name;
  }
};

export const IconGallery = () => (
  <div className="lobby gallery">
    <h1>アイコンの見本</h1>
    <p className="muted">
      src/ui/assets/icons/ の図案 {Object.keys(ICONS).length} 個。文字色と、4つの席の色の地で並べます。
    </p>
    <ul className="gallery-list">
      {Object.keys(ICONS)
        .sort()
        .map((name) => (
          <li key={name}>
            <span className="gallery-icons">
              <Icon name={name} size={32} />
              {[0, 1, 2, 3].map((seat) => (
                <span key={seat} className={`seat-bg-${seat} gallery-chip`}>
                  <Icon name={name} size={24} />
                </span>
              ))}
            </span>
            <code>{name}</code>
            <span>{iconMeaning(name)}</span>
          </li>
        ))}
    </ul>
    <p>
      <a href="./">ロビーへ</a>
    </p>
  </div>
);
