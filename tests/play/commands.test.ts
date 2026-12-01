// 対話プレイのコマンド(指示書 04 のテスト)。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAME_DATA } from '../../src/data';
import { applyMove, createGame, isGameOver, stateOfRecord, type GameState } from '../../src/game';
import { createRng, nextInt } from '../../src/game/rng';
import { renderShow } from '../../tools/play/render';
import { makeContext, optionIdsOf, run } from './helpers';

/** v0.2 では駅の隣に建物を建てられない。建物を描ける区画が開く道と、その建物の選択肢を探す。 */
const roadThenDraw = (state: GameState, prefer: (cardId: string) => boolean = () => true): [string, string] => {
  for (const road of state.pending?.options.filter((o) => o.startsWith('road:')) ?? []) {
    const after = applyMove(state, road);
    const draw = after.pending?.options.find((o) => o.startsWith('draw:') && prefer(o.split(':')[1] ?? ''));
    if (draw !== undefined) return [road, draw];
  }
  throw new Error('建物を描ける道が見つからない');
};

const recordText = (ctx: ReturnType<typeof makeContext>, name = 'default') => readFileSync(join(ctx.dir, '.play', `${name}.json`), 'utf8');

/** 公開の履歴に出たカード(街に建ったことがある)を除いた、席 seat の非公開のカードの個体ID。 */
const hiddenCardIds = (state: GameState, seat: number): string[] => {
  const p = state.players[seat];
  if (p === undefined) return [];
  const publicIds = new Set(state.history.map((h) => h.cardId));
  return [...p.hand, ...p.plan.flatMap((i) => (i.kind === 'building' ? [i.cardId] : [])), ...p.drafts.map((d) => d.cardId)].filter(
    (id) => !publicIds.has(id),
  );
};

/** 個体ID がそのまま現れるか。department_store#2 の中の store#2 のような部分一致は数えない。 */
const containsId = (text: string, id: string): boolean => new RegExp(`(?<![a-z_])${id}(?![0-9])`).test(text);

describe('席の情報の伏せ方', () => {
  for (const players of [3, 4] as const) {
    // rules.md v0.1 12.2・12.3: 他の席のカードの個体ID・図面の中身・着工の宣言・山の並びを出さない。
    it(`${players}人: 各手の後の全席の show --full`, () => {
      for (const seed of [1, 2, 3]) {
        const rng = createRng(seed);
        let state = createGame({ players, data: GAME_DATA }, seed);
        while (!isGameOver(state) && state.pending !== null) {
          for (const viewer of state.players.map((p) => p.seat)) {
            const out = renderShow(state, viewer, GAME_DATA, { full: true });
            for (const other of state.players.map((p) => p.seat)) {
              if (other === viewer) continue;
              for (const id of hiddenCardIds(state, other)) expect(containsId(out, id), `席${viewer} に ${id}`).toBe(false);
              if (state.phase === 'design') {
                expect(out).not.toMatch(new RegExp(`席${other} 資金.*着工を宣言`));
              }
            }
            for (const id of [...state.cardDeck, ...state.tenantDeck]) expect(containsId(out, id), `山の ${id}`).toBe(false);
            for (const key of state.contractDeck) expect(out).not.toContain(key);
          }
          const options = state.pending.options.filter((o) => !o.startsWith('cancel:'));
          state = applyMove(state, options[nextInt(rng, options.length)] as string);
        }
      }
    }, 120_000);
  }

  // decisions.md I-001: 設計フェイズの間、後の席の出力に出る他の席の数はフェイズ開始時の値である。
  it('設計フェイズの間の他の席の数', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const first = stateOfRecord(JSON.parse(recordText(ctx)));
    const a = first.pending?.player as number;
    // v0.2 では駅の隣に建物を建てられないので、先に道を描いてから建物を描く。
    const [road, draw] = roadThenDraw(first);
    await run(ctx, `move --seat ${a} ${road} ${draw} done`);
    const state = stateOfRecord(JSON.parse(recordText(ctx)));
    const b = state.pending?.player as number;
    const out = (await run(ctx, `show --seat ${b}`)).out;
    expect(out).toContain(`席${a} 資金8 手札7 図面0 設計中0`);
    expect(draw).toMatch(/^draw:/);
    expect(out).not.toMatch(new RegExp(`席${a} .*着工を宣言`));
  });
});

describe('move と --dry-run', () => {
  it('--dry-run は記録を変えず、決められた手前で止まる', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const seat = stateOfRecord(JSON.parse(recordText(ctx))).pending?.player as number;
    const before = recordText(ctx);
    const r = await run(ctx, `move --seat ${seat} --dry-run declare done --or declare`);
    expect(r.code).toBe(0);
    expect(recordText(ctx)).toBe(before);
    expect(r.out).toContain('done の手前で止めた: この手は下見できない(選択待ちが他の席に移る)');
    expect(r.out).toContain('案2: declare');
  });

  it('着工でカードを引く手の手前で止まる', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    let state = stateOfRecord(JSON.parse(recordText(ctx)));
    const seat = state.pending?.player as number;
    const oneAction = (cardId: string) => ['nagaya#', 'store#', 'workshop#', 'park#'].some((k) => cardId.startsWith(k));
    const [road, draw] = roadThenDraw(state, oneAction);
    await run(ctx, `move --seat ${seat} declare ${road} ${draw} done`);
    for (;;) {
      state = stateOfRecord(JSON.parse(recordText(ctx)));
      if (state.pending?.kind !== 'design') break;
      await run(ctx, `move --seat ${state.pending.player} done`);
    }
    expect(state.pending).toMatchObject({ player: seat, kind: 'execute' });
    await run(ctx, `move --seat ${seat} exec`); // 道は引かない
    const r = await run(ctx, `move --seat ${seat} --dry-run exec`);
    expect(r.out).toContain('exec の手前で止めた: この手は下見できない(山札などから引く(非公開情報の公開))');
  });

  it('合法でない ID では記録が変わらず、理由が返る', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const seat = stateOfRecord(JSON.parse(recordText(ctx))).pending?.player as number;
    const before = recordText(ctx);
    const r = await run(ctx, `move --seat ${seat} road:z99`);
    expect(r.code).toBe(1);
    expect(r.out).toContain('止まった: 1手目 road:z99: 合法でない選択肢である');
    expect(recordText(ctx)).toBe(before);
    const other = (seat + 1) % 3;
    const r2 = await run(ctx, `move --seat ${other} done`);
    expect(r2.code).toBe(1);
    expect(r2.out).toContain(`席${other}の番ではない`);
    expect(recordText(ctx)).toBe(before);
  });
});

describe('wait', () => {
  it('自分の番・時間切れ・終局のどれかで終わる', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const seat = stateOfRecord(JSON.parse(recordText(ctx))).pending?.player as number;
    expect((await run(ctx, `wait --seat ${seat}`)).code).toBe(0);
    const other = (seat + 1) % 3;
    const r = await run(ctx, `wait --seat ${other} --timeout 5`);
    expect(r.code).toBe(2);
    expect(r.out).toContain('時間切れ(5秒)');
  });
});

describe('記録', () => {
  it('resume で読み、replay した結果が保存前の局面と一致する', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 4 --seed 9 --game g1');
    let state = createGame({ players: 4, data: GAME_DATA }, 9);
    const rng = createRng(3);
    for (let i = 0; i < 40; i += 1) {
      const options = (state.pending?.options ?? []).filter((o) => !o.startsWith('cancel:'));
      const id = options[nextInt(rng, options.length)] as string;
      const r = await run(ctx, `move --game g1 --seat ${state.pending?.player} ${id}`);
      expect(r.code, r.out).toBe(0);
      state = applyMove(state, id);
    }
    await run(ctx, 'new --players 3 --seed 1 --game other');
    const r = await run(ctx, 'resume --game g1');
    expect(r.out).toContain('対局 g1 を再開した');
    expect(stateOfRecord(JSON.parse(recordText(ctx, 'g1')))).toEqual(state);
    expect(ctx.store.currentName()).toBe('g1');
  });

  it('undo は自分の直前の手だけを、チェックポイントを越えずに取り消す', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const state = stateOfRecord(JSON.parse(recordText(ctx)));
    const seat = state.pending?.player as number;
    await run(ctx, `move --seat ${seat} declare`);
    expect((await run(ctx, `undo --seat ${(seat + 1) % 3}`)).code).toBe(1);
    const r = await run(ctx, `undo --seat ${seat}`);
    expect(r.code, r.out).toBe(0);
    expect(JSON.parse(recordText(ctx)).moves).toEqual([]);
    await run(ctx, `move --seat ${seat} done`);
    const r2 = await run(ctx, `undo --seat ${seat}`);
    expect(r2.code).toBe(1);
    expect(r2.out).toContain('チェックポイント');
  });

  it('log は公開の出来事と、--seat でその席の出来事を出す', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const seat = stateOfRecord(JSON.parse(recordText(ctx))).pending?.player as number;
    await run(ctx, `move --seat ${seat} declare done`);
    expect((await run(ctx, 'log')).out).not.toContain('着工を宣言した');
    expect((await run(ctx, `log --seat ${seat}`)).out).toContain(`席${seat} は着工を宣言した`);
  });
});

describe('コマンドだけを使う乱択の打ち手', () => {
  for (const players of [3, 4] as const) {
    it(`${players}人の対局を最後まで進める`, async () => {
      const ctx = makeContext();
      await run(ctx, `new --players ${players} --seed ${players * 11}`);
      const rng = createRng(players);
      let moves = 0;
      for (;;) {
        let mine: { seat: number; out: string } | null = null;
        for (let seat = 0; seat < players && mine === null; seat += 1) {
          const r = await run(ctx, `wait --seat ${seat} --timeout 0 --full`);
          if (r.out.includes('終局した。\n最終得点')) {
            expect(r.out).toContain('最終得点');
            const exported = await run(ctx, 'export');
            expect(exported.code, exported.out).toBe(0);
            expect(moves).toBeGreaterThan(50);
            return;
          }
          if (r.code === 0) mine = { seat, out: r.out };
        }
        if (mine === null) throw new Error('どの席の番でもない');
        const ids = optionIdsOf(mine.out).filter((id) => !id.startsWith('cancel:'));
        expect(ids.length).toBeGreaterThan(0);
        const r = await run(ctx, `move --seat ${mine.seat} ${ids[nextInt(rng, ids.length)]}`);
        expect(r.code, r.out).toBe(0);
        moves += 1;
        expect(moves).toBeLessThan(2000);
      }
    }, 120_000);
  }
});

describe('記録の書き込みの食い違い', () => {
  it('手数が変わっていたら書き込まない', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 5');
    const record = JSON.parse(recordText(ctx));
    expect(() => ctx.store.save('default', record, 3)).toThrow('記録の手数が 3 から 0 に変わっていた');
  });
});

describe('試遊を受けた改善', () => {
  it('wait は、自分の前の手から後の出来事を先に出す', async () => {
    const ctx = makeContext();
    await run(ctx, 'new --players 3 --seed 99');
    const order = stateOfRecord(JSON.parse(recordText(ctx))).order;
    const [a, b] = order as [number, number];
    await run(ctx, `move --seat ${a} declare done`);
    const r = await run(ctx, `wait --seat ${b} --timeout 0`);
    expect(r.out).toContain('あなたの前の手から後の出来事:');
    expect(r.out).toContain(`席${a} は設計を終えた`);
    // 他の席の宣言は設計フェイズの間は出さない。
    expect(r.out).not.toContain(`席${a} は着工を宣言した`);
  });

  it('自分が引いたカードは、個体IDの行だけを出す', async () => {
    const { displayEvents } = await import('../../tools/play/text');
    const events = [
      { visibleTo: 0, type: 'card_drawn', seat: 0, cardId: 'nagaya#1' },
      { visibleTo: 'all', type: 'cards_drawn', seat: 0, count: 1 },
      { visibleTo: 'all', type: 'cards_drawn', seat: 1, count: 1 },
    ] as const;
    expect(displayEvents([...events], 0).map((e) => e.type)).toEqual(['card_drawn', 'cards_drawn']);
    expect(displayEvents([...events], 0).at(-1)).toMatchObject({ seat: 1 });
  });
});
