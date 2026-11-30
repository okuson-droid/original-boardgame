import sys, json
import sim
from run import run, winrate_matrix, KS

EXPS = {
 'E0_ルール書どおり': {},
 'E1_着工の行動力2': dict(merge_ap=2),
 'E2_入居者を倍(毎R4人・上限8)': dict(arrivals=4, pool_cap=8, tenant_deck_mult=2),
 'E3_空きは着工時だけ埋まる': dict(autofill=False),
 'E4_予告を3ラウンド先まで': dict(preview_rounds=3),
 'E5_一括ボーナス(3棟で+3点)': dict(bundle_from=3, bundle_pts=3),
 'E6_行動力4': dict(ap=4),
 'E7_空き家も半分得点': dict(vacant_pts=0.5),
 'E8_封鎖禁止': dict(no_seal=True),
 'H1_着工コスト1.5相当': dict(ap=6, merge_ap=3, ap_scale=2),
 'F2_着工手数料2': dict(merge_fee=2),
 'F3_着工手数料3': dict(merge_fee=3),
 'F4_着工手数料4': dict(merge_fee=4),
 'G1_行動力4・着工2': dict(ap=4, merge_ap=2),
 'G2_行動力5・着工2': dict(ap=5, merge_ap=2),
 'G3_行動力4・着工1': dict(ap=4, merge_ap=1),
 'G4_行動力5・着工3': dict(ap=5, merge_ap=3),
}

def summary(name, cfg, n):
    sim.set_cfg(**cfg)
    out = run(n, quiet=True)
    A = winrate_matrix(out)
    g = out['games']; t = out['tot']
    print(f'=== {name} {cfg} 対局{g}')
    for i in KS:
        print(f'  I{i}: ' + ' '.join(f'{A[(i,j)]*100:5.1f}' for j in KS) +
              f"   得点{out['by_pol'][i]['total']/out['by_pol'][i]['n']:5.1f} 建物{out['by_pol'][i]['bcount']/out['by_pol'][i]['n']:4.1f} 道{out['by_pol'][i]['rcount']/out['by_pol'][i]['n']:4.1f} 入居{out['by_pol'][i]['filled']/out['by_pol'][i]['n']:4.1f} 残金{out['by_pol'][i]['cash']/out['by_pol'][i]['n']:5.1f}")
    print(f"  衝突(場所){t['conf_position']/g:4.1f} 連鎖{t['cascade']/g:4.1f} 立ち退き{t['evict']/g:4.2f} 去った入居者{t['departed']/max(1,t['tenants_entered'])*100:4.0f}% 封鎖{t['sealed_games']/g*100:4.0f}%(早期{t['sealed_early_games']/g*100:4.0f}%) 未使用の行動力{t['ap_unused']/g:4.1f} 先手勝率{out['marker_win']/g*100:4.1f}%")
    sys.stdout.flush()
    return out

if __name__ == '__main__':
    n = int(sys.argv[1])
    names = sys.argv[2:] or list(EXPS)
    for nm in names:
        key = [k for k in EXPS if k.startswith(nm)][0]
        summary(key, EXPS[key], n)
