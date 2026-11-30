// データ一式の版を作るための、決定的な直列化とハッシュである。
// 暗号用途ではない。データが変わったことを対局の記録から見分けるために使う。

/** オブジェクトのキーを辞書順に並べて JSON にする。配列の順は保つ。 */
export const canonicalJson = (value: unknown): string => {
  if (value === null || typeof value !== 'object') {
    const json = JSON.stringify(value);
    if (json === undefined) {
      throw new Error(`JSON に直列化できない値である: ${String(value)}`);
    }
    return json;
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  const entries = Object.entries(value)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
  return `{${entries.join(',')}}`;
};

const FNV_OFFSET_BASIS_64 = 0xcbf29ce484222325n;
const FNV_PRIME_64 = 0x100000001b3n;
const MASK_64 = 0xffffffffffffffffn;

/** 文字列の UTF-8 表現に対する FNV-1a(64ビット)を16桁の16進で返す。 */
export const fnv1a64 = (text: string): string => {
  let hash = FNV_OFFSET_BASIS_64;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME_64) & MASK_64;
  }
  return hash.toString(16).padStart(16, '0');
};
