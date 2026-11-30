// 第3段階: 住宅の補正、公募の行動、建った後・入居した後の扱い、立地条件の衝突。
import { describe, expect, it } from 'vitest';
import { contractStatus, explain, finalScores, labelOf, overlay, scoreNow } from '../../src/game';
import type { GameState } from '../../src/game';
import { FULL_DATA } from '../fixtures/data/full';
import { at, declare, eventsOf, finishDesign, giveKey, move, optionsOf, place, putPlan, putRoad, recruitOf, refresh, setRecruit, setupGame, WIDE_ROWS } from './helpers';

const wide = (): GameState => setupGame({ rows: WIDE_ROWS, data: FULL_DATA });

describe('住宅の補正(11.3)', () => {
  const bonusOf = (prepare: (s: GameState) => void): number => {
    const s = wide();
    prepare(s);
    return scoreNow(s, 0).houseBonus;
  };

  // rules.md v0.1 11.3: 緑・史跡・丘は+1、公害は-1。持ち主を問わない。
  it('緑・史跡・丘・公害のそれぞれ', () => {
    expect(bonusOf((s) => { place(s, 'nagaya', 'a4', 0, ['student']); place(s, 'park', 'a5', 1); })).toBe(1);
    expect(bonusOf((s) => place(s, 'nagaya', 'e3', 0, ['student']))).toBe(1);
    expect(bonusOf((s) => place(s, 'nagaya', 'c4', 0, ['student']))).toBe(1);
    expect(bonusOf((s) => { place(s, 'nagaya', 'a4', 0, ['student']); place(s, 'workshop', 'a5', 2); })).toBe(-1);
  });

  // rules.md v0.1 3.2.4: 史跡は緑の建物ではないが、住宅の補正には効く。緑の建物2つなら+2。
  it('組み合わせ', () => {
    expect(
      bonusOf((s) => {
        place(s, 'nagaya', 'c4', 0, ['student']); // 丘 +1
        place(s, 'park', 'b4', 1); // 緑 +1
        place(s, 'library', 'c3', 1); // 緑 +1(丘の上でも公共は眺望を持たない)
        place(s, 'workshop', 'c5', 2); // 公害 -1
      }),
    ).toBe(2);
  });

  // rules.md v0.1 11.3: 補正後の得点は0を下回らない。
  it('0で止まる', () => {
    const s = wide();
    place(s, 'nagaya', 'f4', 0, ['student']); // 2点
    place(s, 'workshop', 'f3', 1);
    place(s, 'workshop', 'f5', 1);
    place(s, 'workshop', 'g4', 1);
    expect(scoreNow(s, 0)).toMatchObject({ buildings: 2, houseBonus: -2 });
  });

  // rules.md v0.1 11.3: 入居者のいない住宅には掛からない。
  it('入居者のいない住宅には掛からない', () => {
    expect(bonusOf((s) => { place(s, 'nagaya', 'a4'); place(s, 'park', 'a5', 1); })).toBe(0);
  });
});

/** 公開中の公募を指定し、席0の街に長屋を4つ置いた状態(住宅街まであと1つ)。 */
const nearResidential = (): GameState => {
  const s = wide();
  s.openContracts = ['residential_district', 'bridges'];
  putRoad(s, 'a2', 1);
  putRoad(s, 'a3', 1);
  putRoad(s, 'a4', 1);
  for (const n of ['b1', 'b2', 'b3', 'b4']) place(s, 'nagaya', n);
  setRecruit(s, []);
  return refresh(s);
};

describe('公募の行動(6.4、8.4、11.5)', () => {
  // rules.md v0.1 6.4.2: 重ね図で条件を満たす公募だけを描ける。
  it('描くときは重ね図で判定する', () => {
    let s = nearResidential();
    const card = giveKey(s, 0, 'nagaya');
    refresh(s);
    expect(optionsOf(s)).not.toContain('contract:residential_district');
    s = move(s, `draw:${card}:a5`);
    expect(optionsOf(s)).toContain('contract:residential_district');
    s = move(s, 'contract:residential_district');
    // 同じ公募を図面に2つ描くことはできない。
    expect(optionsOf(s)).not.toContain('contract:residential_district');
    expect(contractStatus(s, 0).find((c) => c.key === 'residential_district')).toMatchObject({ owner: null, satisfied: true });
    expect(overlay(s, 0).at(-1)).toMatchObject({ itemId: 'a2', cell: null, applied: true });
  });

  // rules.md v0.1 8.4.1、11.5: 着工でその時点の街が条件を満たせば得る。1件4点。
  it('着工で得て、4点になる', () => {
    let s = nearResidential();
    const card = giveKey(s, 0, 'nagaya');
    refresh(s);
    s = move(s, `draw:${card}:a5`, 'contract:residential_district', 'declare');
    s = finishDesign(s);
    s = move(s, 'exec');
    expect(eventsOf(s, 'contract_gained')).toEqual([{ visibleTo: 'all', type: 'contract_gained', seat: 0, itemId: 'a2', key: 'residential_district' }]);
    expect(s.contractOwners).toEqual({ residential_district: 0 });
    expect(scoreNow(s, 0).contracts).toBe(4);
  });

  // rules.md v0.1 8.4.2: 先に建物が撤回されて条件を満たさなければ、撤回になる。
  it('条件を満たさなければ撤回になる', () => {
    let s = nearResidential();
    const card = giveKey(s, 0, 'nagaya');
    refresh(s);
    s = move(s, `draw:${card}:a5`, 'contract:residential_district', 'declare');
    s = finishDesign(s);
    s = move(s, 'withdraw');
    expect(eventsOf(s, 'withdraw').at(-1)).toMatchObject({ itemId: 'a2', auto: true, causes: ['contract'] });
    expect(s.contractOwners).toEqual({});
  });

  // rules.md v0.1 8.4.2: 同じ着工フェイズで先に他の席が得ていたら、撤回になる。
  it('先に得られていたら撤回になる', () => {
    let s = wide();
    s.openContracts = ['park_city'];
    for (const [seat, cells] of [[0, ['a3', 'a5', 'b7']], [1, ['f1', 'f3', 'g1']]] as const) {
      for (const n of cells) place(s, 'park', n, seat);
      putPlan(s, seat, { kind: 'road', cell: seat === 0 ? 'a2' : 'g6' });
      const p = s.players[seat];
      if (p !== undefined) p.plan.push({ id: `${'ab'[seat]}9`, kind: 'contract', key: 'park_city' });
    }
    setRecruit(s, []);
    s = finishDesign(declare(s, 0, 1));
    s = move(s, 'exec'); // 席0: 道、続けて公募を得る
    expect(s.contractOwners).toEqual({ park_city: 0 });
    s = move(s, 'exec'); // 席1: 道、続けて公募は撤回
    expect(eventsOf(s, 'withdraw')).toEqual([{ visibleTo: 'all', type: 'withdraw', seat: 1, itemId: 'b9', auto: true, causes: ['contract'] }]);
    const over = { ...s, phase: 'over' as const };
    expect(finalScores(over).map((x) => x.contracts)).toEqual([4, 0, 0]);
  });
});

describe('建った後・入居した後(3.5.5、3.6.5)', () => {
  // 3.5.5: 建った後に立地条件が崩れても建物は残る。3.6.5: 入居した後に好みが崩れても入居者は出ていかない。
  it('公園が立ち退かされても、邸宅と家族は残る', () => {
    let s = wide();
    putRoad(s, 'a2', 2);
    place(s, 'park', 'a3', 2);
    place(s, 'mansion', 'b3', 0, ['family']);
    setRecruit(s, []);
    putPlan(s, 1, { kind: 'building', cardId: 'store#1', cell: 'a3' });
    s = finishDesign(declare(s, 1));
    s = move(s, 'evict');
    expect(s.city[at(s, 'a3')]).toMatchObject({ owner: 1, cardId: 'store#1' });
    expect(s.city[at(s, 'b3')]).toMatchObject({ owner: 0, tenants: [expect.stringMatching(/^family#/)] });
  });
});

describe('立地条件の衝突(8.5)', () => {
  // rules.md v0.1 8.5: カードの立地条件を満たさない → 撤回・設計変更。設計変更先も立地条件を満たす区画だけ(8.6.2)。
  it('前の公園が撤回されると、邸宅は立地条件で衝突する', () => {
    let s = wide();
    putRoad(s, 'a2', 1);
    putRoad(s, 'a3', 1);
    place(s, 'park', 'b4', 1);
    setRecruit(s, []);
    putPlan(s, 0, { kind: 'building', cardId: 'park#1', cell: 'b2' });
    putPlan(s, 0, { kind: 'building', cardId: 'mansion#1', cell: 'b1' });
    place(s, 'store', 'b2', 1);
    s = finishDesign(declare(s, 0));
    s = move(s, 'withdraw');
    expect(s.pending?.kind).toBe('conflict');
    expect(optionsOf(s)).toEqual(['withdraw', 'redesign:a4', 'redesign:b3']);
  });
});

describe('選べない理由と選択肢の文(第3段階)', () => {
  it('立地条件・公募の理由と、公募の選択肢の文', () => {
    const s = nearResidential();
    const mansion = giveKey(s, 0, 'mansion');
    refresh(s);
    expect(explain(s, 0, { type: 'card', cardId: mansion, cell: at(s, 'a5') })).toBe(
      '重ね図で、立地条件「緑の特性を持つ建物に隣接」を満たさない(緑の特性を持つ建物に隣接していない)',
    );
    expect(explain(s, 0, { type: 'contract', key: 'residential_district' })).toBe(
      '重ね図で、公募「住宅街」の条件を満たさない(自分の住宅: 4/5)',
    );
    expect(labelOf(s, 'contract:bridges')).toBe('公募「架け橋」に応じる(行動力1、条件: 自分の橋を2つ持つ)');
  });

  it('好みを満たさない理由', () => {
    let s = wide();
    place(s, 'nagaya', 'a2');
    const [couple, student] = recruitOf(s, 'couple', 'student');
    s = finishDesign(refresh(s));
    expect(s.pending).toMatchObject({ player: 0, kind: 'fill' });
    expect(optionsOf(s)).toEqual([`take:${student}:a2`, 'pass']);
    expect(explain(s, 0, { type: 'tenant', tenantId: couple as string, cell: at(s, 'a2') })).toBe(
      '入居者の好み「丘の上」を満たさない(丘の上でない)',
    );
  });
});
