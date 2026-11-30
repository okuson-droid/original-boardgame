"""総当たりの自己対戦と集計"""
import sys
import json
from collections import Counter, defaultdict
import sim
from sim import Game, CARDS
from bots import IntervalBot

KS = [1, 2, 3, 6]


def run(n_per_seat=500, seed0=0, bot_kwargs=None, quiet=False):
    bot_kwargs = bot_kwargs or {}
    win = defaultdict(float)       # (i,j) -> i の勝ち数
    cnt = defaultdict(int)
    tot = Counter()
    built = Counter()
    seen = Counter()
    by_pol = defaultdict(Counter)  # 方針ごとの得点内訳など
    marker_win = 0
    games = 0
    seed = seed0
    for i in KS:
        for j in KS:
            for marker in (0, 1):
                for _ in range(n_per_seat):
                    seed += 1
                    g = Game([IntervalBot(i, **bot_kwargs), IntervalBot(j, **bot_kwargs)], seed=seed, marker=marker)
                    w, res = g.play()
                    games += 1
                    win[(i, j)] += 1 if w == 0 else 0
                    cnt[(i, j)] += 1
                    if w == marker:
                        marker_win += 1
                    tot.update(g.st)
                    if 'sealed_round' in g.st:
                        tot['sealed_games'] += 1
                    if 'sealed_early' in g.st:
                        tot['sealed_early_games'] += 1
                    built.update(g.built)
                    seen.update(g.seen)
                    for pid, k in ((0, i), (1, j)):
                        c = by_pol[k]
                        c['n'] += 1
                        for key in ('total', 'bld', 'adj', 'road', 'con', 'bonus', 'money', 'cash', 'slots', 'filled', 'hand'):
                            c[key] += res[pid][key]
                        c['bcount'] += sum(1 for v in g.board.values() if sim.is_bld(v) and v['o'] == pid)
                        c['rcount'] += sum(1 for v in g.board.values() if v is not None and v['k'] == 'road' and v['o'] == pid)
    out = dict(games=games, win=win, cnt=cnt, tot=tot, built=built, seen=seen, by_pol=by_pol, marker_win=marker_win)
    if not quiet:
        report(out)
    return out


def winrate_matrix(out):
    """A[i][j] = 方針 i が方針 j に勝つ割合(席順を平均)"""
    A = {}
    for i in KS:
        for j in KS:
            w = out['win'][(i, j)] + (out['cnt'][(j, i)] - out['win'][(j, i)])
            n = out['cnt'][(i, j)] + out['cnt'][(j, i)]
            A[(i, j)] = w / n
    return A


def report(out):
    g = out['games']
    t = out['tot']
    print(f'対局数 {g}')
    A = winrate_matrix(out)
    print('勝率(行の方針が列の方針に勝つ割合)')
    print('      ' + ''.join(f'  I{j:<4}' for j in KS))
    for i in KS:
        print(f'  I{i:<3}' + ''.join(f'  {A[(i, j)]*100:5.1f}' for j in KS))
    print('方針ごとの平均')
    for k in KS:
        c = out['by_pol'][k]
        n = c['n']
        print(f"  I{k}: 得点{c['total']/n:5.2f} (建物{c['bld']/n:4.2f} 道{c['road']/n:4.2f} 公募{c['con']/n:4.2f} 資金{c['money']/n:4.2f}) "
              f"建物数{c['bcount']/n:4.2f} 道数{c['rcount']/n:4.2f} 残金{c['cash']/n:5.2f} 受け入れ枠{c['slots']/n:4.2f} 入居{c['filled']/n:4.2f} 手札{c['hand']/n:4.2f}")
    print('1対局あたり')
    for key in ('buildings', 'roads', 'merges', 'both_merge', 'conf_position', 'conf_connection', 'conf_condition',
                'conf_cost', 'conf_contract', 'conf_road_on_road', 'cascade', 'redesign', 'evict', 'withdraw',
                'voluntary_withdraw', 'tenants_entered', 'housed', 'departed', 'ap_unused', 'deck_empty_draw'):
        print(f'  {key:20s} {t[key]/g:6.2f}')
    print(f"  封鎖が起きた対局の割合 {t['sealed_games']/g*100:5.1f}% (第4ラウンドまでに {t['sealed_early_games']/g*100:5.1f}%)")
    print(f"  建てられるカードがなかった設計フェイズの割合 {t['stuck_rounds']/max(1,t['design_rounds'])*100:5.1f}%")
    print(f"  先手マーカーを最初に持つ側の勝率 {out['marker_win']/g*100:5.1f}%")
    print('カードごとの建設率(建った枚数 / 手札に来た枚数)')
    for c in CARDS:
        s = out['seen'][c]
        print(f"  {c:8s} {out['built'][c]/max(1,s)*100:5.1f}%  (来た{s/g:4.2f}枚/局)")


if __name__ == '__main__':
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 200
    run(n)
