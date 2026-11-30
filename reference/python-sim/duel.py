import sys, json
import sim
from sim import Game
from bots import IntervalBot, AdaptiveBot, NullBot

def mk(s):
    if s.startswith('I'): return IntervalBot(int(s[1:]))
    if s == 'NULL': return NullBot()
    return AdaptiveBot(s.split('-')[1])

def duel(a, b, n, cfg):
    sim.set_cfg(**cfg)
    w = 0; sa = sb = 0; merges_a = 0
    for marker in (0, 1):
        for seat in (0, 1):
            for s in range(n):
                seed = 100000 + s + 7919 * marker + 104729 * seat
                bots = [mk(a), mk(b)] if seat == 0 else [mk(b), mk(a)]
                g = Game(bots, seed=seed, marker=marker)
                win, res = g.play()
                ia = 0 if seat == 0 else 1
                w += 1 if win == ia else 0
                sa += res[ia]['total']; sb += res[1 - ia]['total']
    N = 4 * n
    print(f'{a:10s} vs {b:10s} {cfg}: 勝率 {w/N*100:5.1f}%  平均得点 {sa/N:5.1f} 対 {sb/N:5.1f}  (対局{N})')

if __name__ == '__main__':
    n = int(sys.argv[1])
    cfg = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
    for a, b in [('AD-tenant', 'I1'), ('AD-tenant', 'I2'), ('AD-bld', 'I1'), ('AD-bld', 'I2'), ('AD-tenant', 'AD-bld'), ('NULL', 'I1'), ('NULL', 'I6')]:
        duel(a, b, n, cfg)
