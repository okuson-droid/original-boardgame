// 図案の検査(styleguide.md 4・6章): データの系統・特性・入居者の種類にはすべて図案があり、図案は path だけでできている。
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GAME_DATA } from '../../src/data';
import { ICONS } from '../../src/ui/assets/icons';
import { iconMeaning } from '../../src/ui/IconGallery';

const DIR = new URL('../../src/ui/assets/icons/', import.meta.url);

describe('図案', () => {
  it('データに出てくる系統・特性・入居者の種類と、席の印に、すべて図案がある', () => {
    const needed = new Set<string>([
      ...GAME_DATA.cards.map((c) => `category-${c.category}`),
      ...GAME_DATA.cards.flatMap((c) => c.traits.map((t) => `trait-${t}`)),
      ...GAME_DATA.tenants.map((t) => `tenant-${t.tenantType}`),
      ...[0, 1, 2, 3].map((s) => `seat-${s}`),
      'money',
      'points',
      'income',
      'action',
    ]);
    for (const name of needed) expect(ICONS[name]?.paths.length ?? 0, name).toBeGreaterThan(0);
  });

  it('ファイルは viewBox 0 0 24 24 で、path だけを持ち、色を書かない', () => {
    for (const file of readdirSync(DIR)) {
      const text = readFileSync(new URL(file, DIR), 'utf8');
      expect(text, file).toContain('viewBox="0 0 24 24"');
      const tags = [...text.matchAll(/<(\w+)/g)].map((m) => m[1]);
      expect(new Set(tags), file).toEqual(new Set(['svg', 'path']));
      expect(text, file).not.toMatch(/(stroke|fill)="#/);
    }
  });

  it('見本のページで、どの図案にも意味の文がある', () => {
    for (const name of Object.keys(ICONS)) expect(iconMeaning(name), name).not.toBe(name);
  });
});
