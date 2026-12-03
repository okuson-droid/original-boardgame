// シミュレーションの実行と集計である。
// 使い方: node --import ./tools/play/register.mjs sim/run.ts <実験名> [局数]
// 実験は sim/experiments.ts に定義する。結果は Markdown で標準出力に出す(sim/reports/ に保存する)。
import type { GameData } from '../src/data';
import { applyMove, createGame, finalScores, isGameOver, type GameState } from '../src/game';
import { createRng } from '../src/game/rng';
import { chooseMove, PROFILES, type Profile } from './agents';

export type Table = { readonly players: 3 | 4; readonly profiles: readonly string[] };

export type GameResult = {
  readonly seed: number;
  /** 席ごとの、最初の受付順の位置(0始まり)。 */
  readonly startPosition: number[];
  readonly profile: string[];
  readonly total: number[];
  readonly rank: number[];
  readonly parts: { buildings: number; houseBonus: number; roads: number; contracts: number; money: number }[];
  readonly moneyLeft: number[];
  readonly built: Record<string, number>;
  readonly contracts: string[];
  readonly openContracts: number;
  readonly openKeys: string[];
  readonly evictions: number;
  readonly withdrawals: number;
  readonly swaps: number;
  /** 各席の各ラウンドの最初の設計の局面で、建物を描ける区画の数(手札のどれかで)。 */
  readonly buildCells: number[];
  readonly moves: number;
  /** 終局時の系統ごとの [入居者のいる建物, 建物] の数(公共を除く)。 */
  readonly occupancy: Record<string, [number, number]>;
  /** 終局時に街の建物にいる入居者の数(入居者の種類ごと)。 */
  readonly seated: Record<string, number>;
  /** 募集の上限を超えて去った入居者の数(入居者の種類ごと)。 */
  readonly departed: Record<string, number>;
  readonly anomaly: string | null;
};

const MAX_MOVES = 3000;

export const playGame = (data: GameData, table: Table, seed: number): GameResult => {
  // 席に性格を割り当てる。席の番号を seed でずらして、性格と席の偏りを打ち消す。
  const n = table.players;
  const profile = Array.from({ length: n }, (_, seat) => table.profiles[(seat + seed) % table.profiles.length] as string);
  const agents: Profile[] = profile.map((p) => {
    const found = PROFILES[p];
    if (found === undefined) throw new Error(`性格がない: ${p}`);
    return found;
  });
  const rng = createRng(seed * 104729 + 7);
  let state: GameState = createGame({ players: n, data }, seed);
  const startPosition = state.players.map((p) => state.order.indexOf(p.seat));
  let moves = 0;
  let evictions = 0;
  let withdrawals = 0;
  let swaps = 0;
  const buildCells: number[] = [];
  const sampled = new Set<string>();
  let anomaly: string | null = null;
  while (!isGameOver(state)) {
    const pending = state.pending;
    if (pending === null || pending.options.length === 0) {
      anomaly = '選択肢がない';
      break;
    }
    if (pending.kind === 'design') {
      const key = `${state.round}:${pending.player}`;
      if (!sampled.has(key)) {
        sampled.add(key);
        buildCells.push(new Set(pending.options.filter((o) => o.startsWith('draw:')).map((o) => o.split(':')[2])).size);
      }
    }
    const move = chooseMove(state, agents[pending.player] as Profile, rng);
    state = applyMove(state, move);
    for (const e of state.events) {
      if (e.type === 'evict') evictions += 1;
      if (e.type === 'withdraw') withdrawals += 1;
      if (e.type === 'design_swap') swaps += 1;
    }
    moves += 1;
    if (moves > MAX_MOVES) {
      anomaly = '終局しない';
      break;
    }
  }
  const scores = anomaly === null ? finalScores(state) : [];
  const occupancy: Record<string, [number, number]> = { house: [0, 0], shop: [0, 0], factory: [0, 0] };
  for (const c of state.city) {
    if (c?.kind !== 'building') continue;
    const cat = data.cards.find((d) => d.key === c.cardId.split('#')[0])?.category;
    if (cat === undefined || cat === 'public') continue;
    const o = occupancy[cat] as [number, number];
    o[1] += 1;
    if (c.tenants.length > 0) o[0] += 1;
  }
  const keyOf = (id: string) => id.split('#')[0] as string;
  const seated: Record<string, number> = {};
  for (const c of state.city) if (c?.kind === 'building') for (const t of c.tenants) seated[keyOf(t)] = (seated[keyOf(t)] ?? 0) + 1;
  const departed: Record<string, number> = {};
  for (const t of state.departed) departed[keyOf(t)] = (departed[keyOf(t)] ?? 0) + 1;
  const built: Record<string, number> = {};
  for (const h of state.history) if (h.cardId !== null) built[h.cardId.split('#')[0] as string] = (built[h.cardId.split('#')[0] as string] ?? 0) + 1;
  return {
    seed,
    startPosition,
    profile,
    total: scores.map((x) => x.total),
    rank: scores.map((x) => x.rank),
    parts: scores.map((x) => ({ buildings: x.buildings, houseBonus: x.houseBonus, roads: x.roads, contracts: x.contracts, money: x.money })),
    moneyLeft: state.players.map((p) => p.money),
    built,
    contracts: Object.keys(state.contractOwners),
    openContracts: state.openContracts.length,
    openKeys: [...state.openContracts],
    evictions,
    withdrawals,
    swaps,
    buildCells,
    moves,
    occupancy,
    seated,
    departed,
    anomaly,
  };
};

// ---------------------------------------------------------------- 集計

const mean = (xs: readonly number[]) => (xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length);
const sd = (xs: readonly number[]) => {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
};
const f1 = (x: number) => x.toFixed(1);
/** 平均の 95% 信頼区間の半幅。 */
const ci = (xs: readonly number[]) => (xs.length < 2 ? 0 : (1.96 * sd(xs)) / Math.sqrt(xs.length));
/** 比率の 95% 信頼区間の半幅(ポイント)。 */
const pci = (p: number, n: number) => 100 * 1.96 * Math.sqrt((p * (1 - p)) / Math.max(1, n));

export type Summary = { text: string; metrics: Record<string, number> };

export const summarize = (title: string, data: GameData, results: readonly GameResult[]): Summary => {
  const ok = results.filter((r) => r.anomaly === null);
  const anomalies = results.length - ok.length;
  const n = ok[0]?.total.length ?? 0;
  const lines: string[] = [`### ${title}`, '', `- 局数 ${results.length}(異常 ${anomalies})・平均手数 ${f1(mean(ok.map((r) => r.moves)))}`];
  const metrics: Record<string, number> = { anomalies };

  // 受付順の位置ごとの得点と1位率(理不尽さの指標)。
  lines.push('', '| 最初の受付順 | 平均得点 | 1位率 |', '| --- | --- | --- |');
  const winByPos: number[] = [];
  for (let pos = 0; pos < n; pos += 1) {
    const scores: number[] = [];
    let wins = 0;
    for (const r of ok) {
      const seat = r.startPosition.indexOf(pos);
      scores.push(r.total[seat] as number);
      if (r.rank[seat] === 1) wins += 1;
    }
    const p = wins / Math.max(1, ok.length);
    winByPos.push(p);
    lines.push(`| ${pos + 1}番目 | ${f1(mean(scores))} ±${f1(ci(scores))} | ${f1(100 * p)}% ±${f1(pci(p, ok.length))} |`);
    metrics[`win_pos${pos + 1}`] = p;
  }
  metrics.win_pos_spread = Math.max(...winByPos) - Math.min(...winByPos);

  // 性格ごとの得点と1位率(戦略の多様性の指標)。
  const names = [...new Set(ok.flatMap((r) => r.profile))];
  if (names.length > 1) {
    lines.push('', '| 性格 | 平均得点 | 1位率 | 建物 | 補正 | 道 | 公募 | 資金 |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const name of names) {
      const rows = ok.flatMap((r) => r.profile.map((p, seat) => ({ p, seat, r })).filter((x) => x.p === name));
      const scores = rows.map((x) => x.r.total[x.seat] as number);
      const wins = rows.filter((x) => x.r.rank[x.seat] === 1).length;
      const share = wins / Math.max(1, rows.length);
      const part = (k: 'buildings' | 'houseBonus' | 'roads' | 'contracts' | 'money') => f1(mean(rows.map((x) => x.r.parts[x.seat]?.[k] ?? 0)));
      lines.push(
        `| ${name} | ${f1(mean(scores))} ±${f1(ci(scores))} | ${f1(100 * share)}% ±${f1(pci(share, rows.length))} | ${part('buildings')} | ${part('houseBonus')} | ${part('roads')} | ${part('contracts')} | ${part('money')} |`,
      );
      metrics[`win_${name}`] = share;
      metrics[`score_${name}`] = mean(scores);
    }
  }

  // 得点の内訳(全席)。
  const all = ok.flatMap((r) => r.parts);
  const totals = ok.flatMap((r) => r.total);
  lines.push(
    '',
    `- 得点の平均 ${f1(mean(totals))}(内訳: 建物 ${f1(mean(all.map((p) => p.buildings)))}・補正 ${f1(mean(all.map((p) => p.houseBonus)))}・道 ${f1(mean(all.map((p) => p.roads)))}・公募 ${f1(mean(all.map((p) => p.contracts)))}・資金 ${f1(mean(all.map((p) => p.money)))})`,
    `- 1位と最下位の差の平均 ${f1(mean(ok.map((r) => Math.max(...r.total) - Math.min(...r.total))))}`,
    `- 終局時の資金の平均 ${f1(mean(ok.flatMap((r) => r.moneyLeft)))}`,
    `- 建物を描ける区画の数(各ラウンドの最初の設計): 平均 ${f1(mean(ok.flatMap((r) => r.buildCells)))}・0の割合 ${f1(100 * mean(ok.flatMap((r) => r.buildCells.map((c) => (c === 0 ? 1 : 0)))))}%`,
    `- 公募: 公開 ${f1(mean(ok.map((r) => r.openContracts)))}件のうち得られた ${f1(mean(ok.map((r) => r.contracts.length)))}件`,
    `- 立ち退き ${f1(mean(ok.map((r) => r.evictions)))}回/局・撤回 ${f1(mean(ok.map((r) => r.withdrawals)))}回/局・手札の入れ替え ${f1(mean(ok.map((r) => r.swaps)))}回/局`,
  );
  metrics.score_mean = mean(totals);
  metrics.money_left = mean(ok.flatMap((r) => r.moneyLeft));
  metrics.money_points = mean(all.map((p) => p.money));
  metrics.build_cells = mean(ok.flatMap((r) => r.buildCells));
  metrics.build_cells_zero = mean(ok.flatMap((r) => r.buildCells.map((c) => (c === 0 ? 1 : 0))));
  metrics.contracts_gained = mean(ok.map((r) => r.contracts.length));
  metrics.gap = mean(ok.map((r) => Math.max(...r.total) - Math.min(...r.total)));

  const occ = (cat: string) => {
    const filled = ok.reduce((a, r) => a + (r.occupancy[cat]?.[0] ?? 0), 0);
    const total = ok.reduce((a, r) => a + (r.occupancy[cat]?.[1] ?? 0), 0);
    metrics[`occupied_${cat}`] = filled / Math.max(1, total);
    return `${f1((100 * filled) / Math.max(1, total))}%`;
  };
  lines.push(`- 終局時に入居者のいる建物の割合: 住宅 ${occ('house')}・店 ${occ('shop')}・工場 ${occ('factory')}`);
  // カードごとの建った数(1局あたり)と、公募ごとの成立率。
  const cardRow = data.cards.map((c) => `${c.name} ${f1(mean(ok.map((r) => r.built[c.key] ?? 0)))}`);
  lines.push(`- 建った数/局: ${cardRow.join('・')}`);
  const contractRow = data.contracts.map((c) => {
    const open = ok.filter((r) => r.openKeys.includes(c.key)).length;
    const gained = ok.filter((r) => r.contracts.includes(c.key)).length;
    metrics[`contract_${c.key}`] = gained / Math.max(1, open);
    return `${c.name} ${f1((100 * gained) / Math.max(1, open))}%`;
  });
  lines.push(`- 公募の成立率(公開された局のうち得られた割合): ${contractRow.join('・')}`);
  for (const c of data.cards) metrics[`built_${c.key}`] = mean(ok.map((r) => r.built[c.key] ?? 0));
  // カードの建った率(1局あたりの建った数 / 枚数)。使われないカードを見つける。
  const perCopy = data.cards
    .map((c) => ({ c, rate: mean(ok.map((r) => r.built[c.key] ?? 0)) / Math.max(1, c.copies) }))
    .sort((a, b) => a.rate - b.rate);
  for (const { c, rate } of perCopy) metrics[`built_rate_${c.key}`] = rate;
  lines.push(`- 建った率(1局で建った数 / 枚数。低い順): ${perCopy.map(({ c, rate }) => `${c.name} ${f1(100 * rate)}%`).join('・')}`);
  // 入居者の種類ごとの、終局時に住んでいる率と、去った率(枚数あたり)。
  const tenantRows = data.tenants
    .map((t) => ({
      t,
      seated: mean(ok.map((r) => r.seated[t.key] ?? 0)) / Math.max(1, t.copies),
      departed: mean(ok.map((r) => r.departed[t.key] ?? 0)) / Math.max(1, t.copies),
    }))
    .sort((a, b) => a.seated - b.seated);
  for (const { t, seated, departed } of tenantRows) {
    metrics[`seated_${t.key}`] = seated;
    metrics[`departed_${t.key}`] = departed;
  }
  lines.push(
    `- 入居者の住んだ率/去った率(枚数あたり。住んだ率の低い順): ${tenantRows.map(({ t, seated, departed }) => `${t.name} ${f1(100 * seated)}/${f1(100 * departed)}%`).join('・')}`,
  );
  return { text: lines.join('\n'), metrics };
};

export const runTable = (data: GameData, table: Table, games: number, seed0 = 1): GameResult[] =>
  Array.from({ length: games }, (_, i) => playGame(data, table, seed0 + i));
