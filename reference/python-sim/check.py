"""ルール違反がないかの自動検査"""
import sim
from sim import Game, CARDS, TENANTS, DECK, TENANT_DECK, is_bld, CELLS
from bots import IntervalBot
import random

orig_income = Game.income
orig_merge = Game.merge
viol = []

def inv(g, where):
    # 資金が負にならない
    for p in g.players:
        if p.money < 0:
            viol.append((where, 'money<0', g.round, p.pid, p.money))
    # 受け入れ人数と種類
    nb = 0
    for x, v in g.board.items():
        if is_bld(v):
            nb += 1
            cd = CARDS[v['card']]
            if len(v['ten']) > cd['slots']:
                viol.append((where, 'slots', x))
            for t in v['ten']:
                if TENANTS[t][0] != cd['sys']:
                    viol.append((where, 'type', x, t))
    # カードの総数が保たれる
    n = len(g.deck) + nb
    for p in g.players:
        n += len(p.hand) + sum(1 for a in p.blueprint if a['t'] == 'bld') + (1 if p.designing else 0)
    if n != sum(DECK.values()):
        viol.append((where, 'cards', n))
    # 入居者の総数が保たれる(去った人を除く)
    tn = len(g.tdeck) + len(g.pool) + sum(len(l) for l in g.previews) + g.st['departed']
    tn += sum(len(v['ten']) for v in g.board.values() if is_bld(v))
    if tn != sum(TENANT_DECK.values()) * sim.CFG['tenant_deck_mult']:
        viol.append((where, 'tenants', tn))
    # 募集の上限(収入フェイズ直後)
    if where == 'income' and len(g.pool) > sim.CFG['pool_cap']:
        viol.append((where, 'pool', len(g.pool)))

def income(self):
    orig_income(self); inv(self, 'income')
def merge(self, p):
    orig_merge(self, p); inv(self, 'merge')
Game.income = income
Game.merge = merge

# 建設時の合法性は place_bld / place_road の直前で確かめる
orig_pb = Game.place_bld
orig_pr = Game.place_road
def place_bld(self, p, card, x):
    if not sim.bld_legal(self.board, card, x):
        viol.append(('place_bld', card, x, self.round))
    if p.money < CARDS[card]['cost']:
        viol.append(('place_bld_money', card, x))
    orig_pb(self, p, card, x)
def place_road(self, p, x):
    if not sim.road_legal(self.board, x):
        viol.append(('place_road', x, self.round))
    orig_pr(self, p, x)
Game.place_bld = place_bld
Game.place_road = place_road

orig_take = Game.take_one
def take_one(self, p):
    before = {x: list(v['ten']) for x, v in self.board.items() if is_bld(v)}
    pool_before = list(self.pool)
    r = orig_take(self, p)
    if r:
        for x, v in self.board.items():
            if is_bld(v) and len(v['ten']) > len(before[x]):
                t = v['ten'][-1]
                v['ten'].pop()
                if not sim.tenant_ok(self.board, t, x) or v['o'] != p.pid or t not in pool_before:
                    viol.append(('tenant', t, x, self.round))
                v['ten'].append(t)
    return r
Game.take_one = take_one

n = 0
for cfg in ({}, dict(merge_ap=2), dict(merge_fee=3), dict(arrivals=4, pool_cap=8, tenant_deck_mult=2), dict(ap=6, merge_ap=3, ap_scale=2)):
    sim.set_cfg(**cfg)
    for seed in range(400):
        rng = random.Random(seed)
        ks = [rng.choice([1, 2, 3, 6]), rng.choice([1, 2, 3, 6])]
        g = Game([IntervalBot(ks[0]), IntervalBot(ks[1])], seed=seed, marker=seed % 2)
        g.play()
        inv(g, 'end')
        n += 1
print('対局', n, '違反', len(viol))
print(viol[:10])
