// 落とし穴の注意(指示書 04)。取り返しのつかない損の手前で出す。
import { describe, expect, it } from 'vitest';
import { optionPitfalls, standingPitfalls } from '../../src/game';
import { giveCard, move, putBuilding, putRoad, refresh, setupGame } from './helpers';

const codes = (list: { code: string }[]) => list.map((p) => p.code);

describe('落とし穴の注意', () => {
  // rules.md v0.1 5.1.2: 使い残した行動力は失われる。
  it('行動力を残したまま設計を終える', () => {
    const s = setupGame();
    expect(codes(optionPitfalls(s, 0, 'done'))).toEqual(['unused_ap']);
    const t = move(s, 'road:a2', 'road:a3', 'road:a4');
    // 行動力は使い切ったが、図面があって宣言していないので、持ち越しの注意だけが出る。
    expect(codes(optionPitfalls(t, 0, 'done'))).toEqual(['undeclared_plan']);
    const u = move(s, 'road:a2', 'road:a3', 'declare');
    expect(optionPitfalls(u, 0, 'done')).toEqual([]);
  });

  // rules.md v0.1 2.4、8.5: 宣言していて、重ね図で飛ばされる行動がある。
  it('宣言していて飛ばされる行動がある', () => {
    let s = move(setupGame(), 'road:a2', 'road:a3', 'declare');
    expect(standingPitfalls(s, 0)).toEqual([]);
    s.players[0]?.plan.shift();
    s = refresh(s);
    expect(codes(standingPitfalls(s, 0))).toEqual(['skipped_items']);
  });

  // rules.md v0.1 8.3.1: 宣言していて、図面の費用の合計が資金を超える。
  it('宣言していて費用の合計が資金を超える', () => {
    const s = setupGame();
    giveCard(s, 0, 'apartment#1');
    giveCard(s, 0, 'nagaya#1');
    refresh(s);
    (s.players[0] as { money: number }).money = 6;
    const t = move(s, 'draw:nagaya#1:a2', 'draw:apartment#1:b1', 'declare');
    expect(codes(standingPitfalls(t, 0))).toEqual([]);
    const u = move(setupGame(), 'road:b1', 'road:c1', 'declare'); // 1 + 橋 3
    (u.players[0] as { money: number }).money = 3;
    expect(codes(standingPitfalls(u, 0))).toEqual(['over_budget']);
  });

  // rules.md v0.1 11.1: 最終ラウンドに宣言せずに設計を終えると、図面は得点にならない。
  it('最終ラウンドに宣言せずに終える', () => {
    const s = setupGame();
    s.round = 8;
    refresh(s);
    const t = move(s, 'road:a2');
    expect(codes(optionPitfalls(t, 0, 'done'))).toEqual(['unused_ap', 'final_no_declare']);
    const u = move(t, 'declare');
    expect(codes(optionPitfalls(u, 0, 'done'))).toEqual(['unused_ap']);
  });

  // 最終ラウンドに、払い終えられない設計中の建物へ行動力を使う。
  it('最終ラウンドに払い終えられない設計中の建物', () => {
    const s = setupGame();
    s.round = 8;
    s.players[0]?.drafts.push({ id: 'a9', cardId: 'apartment#1', cell: 5, progress: 1 });
    s.cardDeck.splice(s.cardDeck.indexOf('apartment#1'), 1);
    refresh(s);
    // 残り1、行動力3、宣言に1 → 払い終えられる。
    expect(optionPitfalls(s, 0, 'work:a9')).toEqual([]);
    const t = move(s, 'road:a2', 'road:a3');
    // 行動力1しかなく、宣言もまだ → 払い終えても着工できない。
    expect(codes(optionPitfalls(t, 0, 'work:a9'))).toEqual(['unfinishable_draft']);
  });

  // 駅に隣接する空き区画の最後の1つに建物を描くと、その駅から道を伸ばせなくなる。
  it('駅に隣接する最後の空き区画', () => {
    const s = setupGame();
    giveCard(s, 0, 'nagaya#1');
    putBuilding(s, 'a2', 1, 'store#1');
    refresh(s);
    expect(codes(optionPitfalls(s, 0, 'draw:nagaya#1:b1'))).toEqual(['station_blocked']);
    expect(optionPitfalls(s, 0, 'draw:nagaya#1:d5')).toEqual([]);
    // 駅の隣に道があれば、そこから伸ばせるので注意しない。
    const t = setupGame();
    giveCard(t, 0, 'nagaya#1');
    putRoad(t, 'a2', 1);
    refresh(t);
    expect(optionPitfalls(t, 0, 'draw:nagaya#1:b1')).toEqual([]);
  });
});
