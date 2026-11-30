// src/data/ の内容が rules.md の表の写しと一致することを確かめる。
// rules.md を改訂したらデータも改訂する必要があり、そのずれをここで見つける。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARDS, CONTRACTS, TENANTS, type Category, type TenantType, type Trait } from '../src/data';

const RULES = readFileSync(new URL('../rules.md', import.meta.url), 'utf8');

/** 見出しの直後にある Markdown の表の本文の行を、セルの配列で返す。 */
const tableAfter = (marker: string): string[][] => {
  const start = RULES.indexOf(marker);
  if (start < 0) throw new Error(`rules.md に ${marker} がない`);
  const lines = RULES.slice(start).split('\n');
  const first = lines.findIndex((l) => l.startsWith('|'));
  const rows: string[][] = [];
  for (const line of lines.slice(first)) {
    if (!line.startsWith('|')) break;
    rows.push(line.split('|').slice(1, -1).map((cell) => cell.trim()));
  }
  return rows.slice(2); // 見出し行と区切り行を除く
};

const CATEGORY_NAMES: Readonly<Record<Category, string>> = {
  house: '住宅',
  shop: '店',
  factory: '工場',
  public: '公共',
};
const TENANT_TYPE_NAMES: Readonly<Record<TenantType, string>> = {
  resident: '住民',
  shopkeeper: '商店主',
  business: '事業者',
};
const TRAIT_NAMES: Readonly<Record<Trait, string>> = {
  green: '緑',
  pollution: '公害',
  view: '眺望',
  attraction: '集客',
  large: '大型',
};

describe('rules.md の表との一致', () => {
  // rules.md v0.1 3.5.4
  it('建物カードが 3.5.4 の表と一致する', () => {
    const rows = tableAfter('3.5.4');
    const actual = CARDS.map((c) => [
      c.name,
      CATEGORY_NAMES[c.category],
      String(c.cost),
      String(c.actions),
      c.placement.text,
      c.capacity === null ? 'なし' : `${TENANT_TYPE_NAMES[c.capacity.tenantType]}${c.capacity.count}`,
      String(c.points),
      c.traits.length === 0 ? 'なし' : c.traits.map((t) => TRAIT_NAMES[t]).join('・'),
      String(c.copies),
    ]);
    expect(actual).toEqual(rows);
  });

  // rules.md v0.1 3.6.3
  it('入居者が 3.6.3 の表と一致する', () => {
    const rows = tableAfter('3.6.3');
    const actual = TENANTS.map((t) => [
      t.name,
      TENANT_TYPE_NAMES[t.tenantType],
      String(t.rent),
      t.preference.text,
      String(t.copies),
    ]);
    expect(actual).toEqual(rows);
  });

  // rules.md v0.1 3.7.4
  it('公募が 3.7.4 の表と一致する', () => {
    const rows = tableAfter('3.7.4');
    expect(CONTRACTS.map((c) => [c.name, c.text])).toEqual(rows);
  });
});
