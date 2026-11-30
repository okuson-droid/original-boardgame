import sys, json
import sim
from run import run, report, winrate_matrix, KS

def nash(A):
    """対称ゼロ和ゲームの混合均衡(行プレイヤーの最適混合)を線形計画で解く"""
    import numpy as np
    from scipy.optimize import linprog
    n = len(KS)
    M = np.array([[A[(i, j)] - 0.5 for j in KS] for i in KS])
    # maximize v s.t. sum_i x_i M[i][j] >= v for all j
    c = np.zeros(n + 1); c[-1] = -1
    Aub = np.hstack([-M.T, np.ones((n, 1))]); bub = np.zeros(n)
    Aeq = np.array([[1] * n + [0]]); beq = [1]
    r = linprog(c, A_ub=Aub, b_ub=bub, A_eq=Aeq, b_eq=beq, bounds=[(0, 1)] * n + [(None, None)])
    return [round(float(x), 3) for x in r.x[:n]], float(r.x[-1])

def dominated(A):
    out = []
    for k in KS:
        for i in KS:
            if i != k and all(A[(i, j)] > A[(k, j)] for j in KS):
                out.append((k, i))
    return out

if __name__ == '__main__':
    n = int(sys.argv[1]); name = sys.argv[2]
    cfg = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}
    bot = json.loads(sys.argv[4]) if len(sys.argv) > 4 else {}
    sim.set_cfg(**cfg)
    out = run(n, quiet=True, bot_kwargs=bot)
    print('=====', name, cfg, bot)
    report(out)
    A = winrate_matrix(out)
    print('支配される方針(k, それを支配する i):', dominated(A))
    mix, val = nash(A)
    print('均衡の混合:', dict(zip([f'I{k}' for k in KS], mix)), '値', round(val, 4))
    res = dict(name=name, cfg=cfg, games=out['games'],
               A={f'I{i}vsI{j}': A[(i, j)] for i in KS for j in KS},
               mix=mix, by_pol={f'I{k}': dict(out['by_pol'][k]) for k in KS},
               tot=dict(out['tot']), built=dict(out['built']), seen=dict(out['seen']),
               marker_win=out['marker_win'])
    json.dump(res, open(f'res_{name}.json', 'w'), ensure_ascii=False)
