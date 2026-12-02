// 端末ごとの設定と、検査用の URL の指定である。共有するデータには入れない。
export type Speed = 'none' | 'fast' | 'normal';

export type Settings = {
  /** 演出の速度。「なし」では AI を待たずに進め、動きを出さない。 */
  readonly speed: Speed;
  readonly sound: boolean;
  /** 実行の場面(実行する・撤回する)で、実行するを自動で選ぶ(ui_design.md Q4。既定は切)。 */
  readonly autoExec: boolean;
};

export const DEFAULT_SETTINGS: Settings = { speed: 'normal', sound: true, autoExec: false };

const KEY = 'bunki-gouryu:settings:v1';

type Reader = { getItem: (key: string) => string | null };
type Writer = { setItem: (key: string, value: string) => void };

const isSpeed = (v: unknown): v is Speed => v === 'none' || v === 'fast' || v === 'normal';

/** 設定を読む。読めない・壊れているときは既定値で動かす。 */
export const loadSettings = (storage: Reader | null): Settings => {
  try {
    const raw = storage?.getItem(KEY) ?? null;
    if (raw === null) return DEFAULT_SETTINGS;
    const v = JSON.parse(raw) as Partial<Record<keyof Settings, unknown>>;
    return {
      speed: isSpeed(v.speed) ? v.speed : DEFAULT_SETTINGS.speed,
      sound: typeof v.sound === 'boolean' ? v.sound : DEFAULT_SETTINGS.sound,
      autoExec: typeof v.autoExec === 'boolean' ? v.autoExec : DEFAULT_SETTINGS.autoExec,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

/** 設定を保存する。書けないときは何もしない。 */
export const saveSettings = (storage: Writer | null, settings: Settings): void => {
  try {
    storage?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // プライベートモードなどで書けない。保存せずに動かす。
  }
};

/** icons はアイコンの見本のページを開く(styleguide.md 6章)。 */
export type HashOptions = { readonly seed?: number; readonly speed?: Speed; readonly icons?: true };

/** URL の # 以降(例 `#seed=12&speed=none`)を読む。 */
export const parseHash = (hash: string): HashOptions => {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const seedText = params.get('seed');
  const speed = params.get('speed');
  const seed = seedText !== null && /^\d+$/.test(seedText) ? Number(seedText) : undefined;
  return {
    ...(seed === undefined ? {} : { seed }),
    ...(isSpeed(speed) ? { speed } : {}),
    ...(params.has('icons') ? { icons: true as const } : {}),
  };
};

/** AI の1手を待つ時間(ミリ秒)。 */
export const aiDelay = (speed: Speed): number => ({ none: 0, fast: 120, normal: 550 })[speed];
