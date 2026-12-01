// show の出力である。その席に見せてよい情報だけを使う。
// 局面の情報は viewFor(state, seat) から取り、判定は席ごとに安全な src/game の問い合わせ(重ね図・公募の状況・
// 選択肢の文・選べない理由・注意)に任せる。state の非公開の項目を直接読まない。
import type { GameData } from '../../src/data';
import {
  cardCells,
  cellName,
  parseCell,
  neighbors,
  contractStatus,
  fitCells,
  labelOf,
  optionPitfalls,
  overlay,
  scoreNow,
  standingPitfalls,
  viewFor,
  type GameState,
  type PlayerView,
} from '../../src/game';
import {
  CATEGORY_LETTER,
  PENDING_NAME,
  PHASE_NAME,
  cardDef,
  cardSummary,
  contractDef,
  displayEvents,
  eventText,
  seatName,
  tenantDef,
  tenantSummary,
} from './text';

export type ShowOptions = {
  readonly full?: boolean;
  /** 短くした形。手札・募集・公募を1行ずつ短くし、変わりにくい説明を省く。 */
  readonly brief?: boolean;
  readonly gameName?: string;
  readonly moveCount?: number;
};

const TERRAIN_SYMBOL = { plain: '. ', river: '~ ', hill: '^ ', monument: '* ', station: '@ ' } as const;

/** 盤面の記号の凡例。 */
export const BOARD_LEGEND = [
  '盤面の記号(1区画2文字):',
  '  地形   . 平地  ~ 川  ^ 丘  * 史跡  @ 駅',
  '  街     =N 道  #N 橋  HN 住宅  SN 店  FN 工場  PN 公共(N は持ち主の席。丘の上の建物は小文字 h s f p)',
  '  自分の図面(重ね図で重なるもの)  += 道  +# 橋  +H +S +F +P 建物',
  '  設計中の建物                    ?H ?S ?F ?P',
].join('\n');

const boardLines = (state: GameState, view: PlayerView, data: GameData): string[] => {
  const { size, terrain } = view.board;
  const marks = new Map<number, string>();
  if (view.self !== null) {
    for (const entry of overlay(state, view.viewer)) {
      if (!entry.applied || entry.cell === null) continue;
      const planItem = view.self.plan.find((p) => p.id === entry.itemId);
      const draft = view.self.drafts.find((d) => d.id === entry.itemId);
      if (planItem?.kind === 'road') marks.set(entry.cell, terrain[entry.cell] === 'river' ? '+#' : '+=');
      else if (planItem?.kind === 'building') marks.set(entry.cell, `+${CATEGORY_LETTER[cardDef(data, planItem.cardId).category]}`);
      else if (draft !== undefined) marks.set(entry.cell, `?${CATEGORY_LETTER[cardDef(data, draft.cardId).category]}`);
    }
  }
  const header = `    ${Array.from({ length: size }, (_, i) => String(i + 1).padEnd(3)).join('')}`.trimEnd();
  const lines = [header];
  for (let row = 0; row < size; row += 1) {
    const cells: string[] = [];
    for (let col = 0; col < size; col += 1) {
      const cell = row * size + col;
      const s = view.city[cell];
      let symbol: string;
      if (s === null || s === undefined) symbol = marks.get(cell) ?? TERRAIN_SYMBOL[terrain[cell] ?? 'plain'];
      else if (s.kind !== 'building') symbol = `${s.kind === 'road' ? '=' : '#'}${s.owner}`;
      else {
        const letter = CATEGORY_LETTER[cardDef(data, s.cardId).category];
        symbol = `${terrain[cell] === 'hill' ? letter.toLowerCase() : letter}${s.owner}`;
      }
      cells.push(symbol);
    }
    lines.push(` ${'abcdefghijklmnopqrstuvwxyz'[row]}  ${cells.join(' ')}`.trimEnd());
  }
  return lines;
};

const REASON_TEXT = {
  occupied: 'その区画がふさがっている',
  terrain: 'その区画の地形には置けない',
  near_station: '駅に隣接する区画には建物を建てられない',
  disconnected: 'つながりの決まりを満たさない',
  placement: '立地条件を満たさない',
  contract: '公募を得られない(取得済みか、条件を満たさない)',
} as const;

/** 選択肢を、短い形ではまとめて並べる。 */
const optionLines = (state: GameState, view: PlayerView, data: GameData, full: boolean): string[] => {
  const options = view.pending?.options ?? [];
  const seat = view.viewer;
  const size = view.board.size;
  const lines: string[] = [];
  const warn = (id: string) => {
    const pitfalls = optionPitfalls(state, seat, id);
    return pitfalls.length === 0 ? '' : `  ⚠ ${pitfalls.map((p) => p.message).join(' / ')}`;
  };
  if (full) {
    for (const id of options) lines.push(`  ${id} — ${labelOf(state, id)}${warn(id)}`);
    return lines;
  }
  const roads = options.filter((o) => o.startsWith('road:')).map((o) => o.slice(5));
  const redesigns = options.filter((o) => o.startsWith('redesign:')).map((o) => o.slice(9));
  const draws = options.filter((o) => o.startsWith('draw:'));
  const rest = options.filter((o) => !o.startsWith('road:') && !o.startsWith('redesign:') && !o.startsWith('draw:'));
  for (const id of rest) lines.push(`  ${id} — ${labelOf(state, id)}${warn(id)}`);
  if (roads.length > 0) {
    // 橋と丘は費用が違うので印を付ける(費用は着工のときに払う)。
    const marked = roads.map((name) => {
      const id = `road:${name}`;
      const label = labelOf(state, id);
      const cost = /費用 (\d+)/.exec(label)?.[1];
      if (label.includes('橋')) return `${name}(橋${cost})`;
      return cost === undefined || cost === String(data.constants.roadCost) ? name : `${name}(丘${cost})`;
    });
    lines.push(`  road:<区画> — 道を描く(既定の費用 ${data.constants.roadCost}): ${marked.join(' ')}`);
  }
  if (redesigns.length > 0) {
    // 区画ごとに、費用と追加費用の合計を添える。
    const item = view.self?.plan[0];
    const marked = redesigns.map((name) => {
      const match = /費用 (\d+) \+ 追加 (\d+)/.exec(labelOf(state, `redesign:${name}`));
      const paid = match === null ? '' : `計${Number(match[1]) + Number(match[2])}`;
      // 道の行動なら、その区画に置いたときの道の得点(いまの街で)を添える。
      let points = '';
      const cell = parseCell(name, view.board.size);
      if (item?.kind === 'road' && cell !== null) {
        const adjacent = neighbors(cell, view.board.size).filter((n) => {
          const b = view.city[n];
          return b?.kind === 'building' && (!data.constants.roadPointsOwnBuildingsOnly || b.owner === seat);
        }).length;
        const cap = data.constants.roadPointsMaxPerRoad;
        points = `・道${cap > 0 ? Math.min(cap, adjacent) : adjacent}点`;
      }
      return paid === '' && points === '' ? name : `${name}(${paid}${points})`;
    });
    lines.push(`  redesign:<区画> — 設計変更して実行(括弧は払う額): ${marked.join(' ')}`);
  }
  if (view.pending?.kind === 'design' && view.self !== null && (view.self.ap < 1 || draws.length === 0) && view.self.hand.length > 0) {
    lines.push(`  (手札の建物は描けない — ${view.self.ap < 1 ? '行動力が残っていない' : '重ね図で、つながりの決まりを満たす空き区画がない'})`);
  } else if (view.pending?.kind === 'design' && view.self !== null) {
    for (const cardId of view.self.hand) {
      const cells = draws.filter((o) => o.startsWith(`draw:${cardId}:`)).map((o) => o.split(':')[2] ?? '');
      const name = cardDef(data, cardId).name;
      if (cells.length > 0) {
        const risky = cells.filter((c) => optionPitfalls(state, seat, `draw:${cardId}:${c}`).length > 0);
        // 丘の区画は費用が増えるので印を付ける。
        const marked = cells.map((c) => {
          const cell = parseCell(c, view.board.size);
          return cell !== null && view.board.terrain[cell] === 'hill' ? `${c}(丘)` : c;
        });
        lines.push(
          `  draw:${cardId}:<区画> — ${name}: ${marked.join(' ')}${risky.length > 0 ? `  ⚠ ${risky.join(' ')} は駅に隣接する最後の空き区画` : ''}`,
        );
      } else {
        lines.push(`  (${cardId} ${name}: 描ける区画がない — ${noCellReason(state, view, data, cardId)})`);
      }
    }
  }
  void size;
  return lines;
};

const noCellReason = (state: GameState, view: PlayerView, data: GameData, cardId: string): string => {
  if ((view.self?.ap ?? 0) < 1) return '行動力が残っていない';
  const def = cardDef(data, cardId);
  if (cardCells(state, view.viewer, cardId).length === 0 && def.placement.kind === 'all') {
    return `重ね図で、立地条件「${def.placement.text}」とつながりの決まりを同時に満たす空き区画がない`;
  }
  return '重ね図で、つながりの決まりを満たす空き区画がない';
};

/** show の本文。 */
export const renderShow = (state: GameState, seat: number, data: GameData, options: ShowOptions = {}): string => {
  const view = viewFor(state, seat);
  const full = options.full ?? false;
  const brief = !full && (options.brief ?? false);
  const size = view.board.size;
  const out: string[] = [];
  const me = view.players[seat];
  const title = options.gameName === undefined ? '' : `対局 ${options.gameName}・${options.moveCount ?? 0}手目まで・`;
  out.push(`== ${title}${seatName(seat)} から見た局面 ==`);
  out.push(
    `ラウンド ${view.round}/${data.constants.rounds}・${PHASE_NAME[view.phase]}・受付順 ${view.order.map(seatName).join('→')}`,
  );
  if (view.pending === null) out.push('選択待ち: なし(終局)');
  else {
    out.push(`選択待ち: ${seatName(view.pending.player)}(${PENDING_NAME[view.pending.kind]})${view.pending.player === seat ? ' ← あなたの番' : ''}`);
  }
  if (me !== undefined && view.self !== null) {
    const per = data.constants.moneyPerPoint;
    const toNext = per - (me.money % per);
    out.push(
      `自分: 資金 ${me.money}(資金の得点 ${Math.floor(me.money / per)}、あと ${toNext} で +1)・行動力 ${view.self.ap}・着工の宣言 ${view.self.declared ? 'あり' : 'なし'}・得た公募 ${me.contracts.length}件`,
    );
  }
  for (const p of standingPitfalls(state, seat)) out.push(`⚠ ${p.message}`);
  if (view.self !== null && !view.self.declared) {
    const skipped = overlay(state, seat).filter((e) => e.source === 'plan' && !e.applied);
    if (skipped.length > 0) {
      out.push(`⚠ 図面のうち、重ね図で飛ばされる項目がある(${skipped.map((e) => `${e.itemId}: ${REASON_TEXT[e.reason ?? 'occupied']}`).join('、')})`);
    }
  }

  out.push('', '盤面:', ...boardLines(state, view, data));
  if (full) out.push('', BOARD_LEGEND);

  if (view.self !== null) {
    out.push('', `手札(${view.self.hand.length}枚):`);
    for (const id of view.self.hand) {
      const def = cardDef(data, id);
      out.push(brief ? `  ${id} ${def.name} 費用${def.cost} 行動${def.actions} 得点${def.points}` : `  ${id} ${cardSummary(def)}`);
    }
    const entries = overlay(state, seat);
    out.push('', `図面(${view.self.plan.length}件):`);
    for (const item of view.self.plan) {
      const entry = entries.find((e) => e.itemId === item.id);
      const result = entry === undefined ? '' : entry.applied ? '重なる' : `飛ばされる(${REASON_TEXT[entry.reason ?? 'occupied']})`;
      const body =
        item.kind === 'road'
          ? `${cellName(item.cell, size)} に${view.board.terrain[item.cell] === 'river' ? '橋' : '道'}`
          : item.kind === 'building'
            ? `${cardDef(data, item.cardId).name}(${item.cardId}) を ${cellName(item.cell, size)} に`
            : `公募「${contractDef(data, item.key).name}」`;
      out.push(`  ${item.id} ${body} — ${result}`);
    }
    if (view.self.drafts.length > 0) {
      out.push('', '設計中:');
      for (const d of view.self.drafts) {
        const entry = entries.find((e) => e.itemId === d.id);
        const def = cardDef(data, d.cardId);
        out.push(
          `  ${d.id} ${def.name}(${d.cardId}) を ${cellName(d.cell, size)} に 進み ${d.progress}/${def.actions} — 重ね図で${entry?.applied === true ? '重なる' : `飛ばされる(${REASON_TEXT[entry?.reason ?? 'occupied']})`}`,
        );
      }
    }
  }

  const tenantLine = (id: string) => {
    const cells = fitCells(state, seat, id);
    const mark = cells.length > 0 ? `* ` : '  ';
    const def = tenantDef(data, id);
    const body = brief ? `${def.name} 家賃${def.rent} 好み:${def.preference.text}` : tenantSummary(def);
    return `  ${mark}${id} ${body}${cells.length > 0 && full ? `(迎えられる区画: ${cells.map((c) => cellName(c, size)).join(' ')})` : ''}`;
  };
  // 次の収入フェイズで、予告が募集に入ると上限を超える分だけ、古い順に去る(5.3.3)。誰も迎えなかった場合の見込みである。
  const limit = view.players.length * data.constants.recruitLimitPerPlayer;
  const leaving = view.round >= data.constants.rounds ? 0 : Math.max(0, view.recruit.length + view.preview.length - limit);
  out.push('', `募集(${view.recruit.length}人、古い順。* は自分の空きに迎えられる${leaving > 0 ? `。先頭の ${leaving} 人は、誰も迎えなければ次の収入フェイズで去る` : ''}):`);
  view.recruit.forEach((id, i) => out.push(`${tenantLine(id)}${i < leaving ? '  (去る見込み)' : ''}`));
  out.push(`予告(${view.preview.length}人。* はいまの街なら迎えられる):`);
  for (const id of view.preview) out.push(tenantLine(id));

  out.push('', `公募(公開 ${view.openContracts.length}件、伏せてある ${view.hiddenContractCount}件):`);
  for (const c of contractStatus(state, seat)) {
    const owner = c.owner === null ? '未取得' : `${seatName(c.owner)}が取得`;
    const others = c.owner === null && c.othersSatisfying.length > 0 ? `・いまの街で満たしている席: ${c.othersSatisfying.map(seatName).join('、')}` : '';
    const mine = c.owner === null ? `・重ね図で${c.satisfied ? '満たす' : `満たさない(${c.detail})`}${others}` : '';
    out.push(brief ? `  ${c.key} — ${owner}${mine}` : `  ${c.key} ${c.name}: ${c.text} — ${owner}${mine}`);
  }

  out.push('', '他の席:');
  for (const p of view.players) {
    if (p.seat === seat) continue;
    const buildings = view.city.filter((s) => s?.kind === 'building' && s.owner === p.seat);
    const tenants = buildings.reduce((n, s) => n + (s?.kind === 'building' ? s.tenants.length : 0), 0);
    out.push(
      `  ${seatName(p.seat)} 資金${p.money} 手札${p.handCount} 図面${p.planCount} 設計中${p.draftCount} 建物${buildings.length} 入居者${tenants} 公募${p.contracts.length}${p.declared === true ? ' 着工を宣言' : ''}`,
    );
  }
  out.push(`山札 ${view.cardDeckCount}枚・入居者の山 ${view.tenantDeckCount}人`);

  if (full) {
    const score = scoreNow(state, seat);
    out.push('', `いま終わった場合の自分の得点: 建物${score.buildings} 住宅の補正${score.houseBonus} 道${score.roads} 公募${score.contracts} 資金${score.money} 合計${score.total}`);
    if (view.events.length > 0) {
      out.push('', '直前の出来事:');
      for (const e of displayEvents(view.events, seat)) out.push(`  ${eventText(data, size, e)}`);
    }
  }

  if (view.pending?.player === seat) {
    out.push('', `選択肢(${view.pending.options?.length ?? 0}個):`, ...optionLines(state, view, data, full));
  }
  return out.join('\n');
};
