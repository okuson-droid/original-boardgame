"""着工の間隔だけが違うボット。建て方の判断は共通の評価関数。"""
from sim import (TENANT_DECK, CARDS, TENANTS, CELLS, NB, W2, DST, ROUNDS, CFG,
                 REDESIGN_COST, EVICT_PREMIUM, CONTRACTS,
                 overlay, connected_roads, served, bld_legal, road_legal, tenant_ok,
                 contract_ok, is_bld, reach)

MONEY_W = 0.4      # 資金1の価値(点)
THRESH = 0.2       # これ未満の行動は描かない


class IntervalBot:
    def __init__(self, k, bid_amount=0, avoid_seal=True):
        self.avoid_seal = avoid_seal
        self.k = k
        self.name = f'I{k}'
        self.merge_rounds = sorted({r for r in range(1, ROUNDS + 1) if r % k == 0} | {ROUNDS})
        self.bid_amount = bid_amount

    # ----- 予定 -----
    def next_merge(self, r):
        return min(m for m in self.merge_rounds if m >= r)

    def ap_in_round(self, rr):
        return CFG['ap'] - (CFG['merge_ap'] if rr in self.merge_rounds else 0)

    def landing(self, r, ap_now, need):
        """行動数 need の建物を今から描き始めたとき、街に建つラウンド。間に合わなければ None。"""
        rr, avail = r, ap_now
        while need > avail:
            need -= avail
            rr += 1
            if rr > ROUNDS:
                return None
            avail = self.ap_in_round(rr)
        return self.next_merge(rr)

    def budget_at(self, g, p, land):
        inc = (land - g.round) * (CFG['base_income'] + g.rents(p.pid))
        committed = CFG['merge_fee']
        for a in p.blueprint:
            committed += 1 if a['t'] == 'road' else (CARDS[a['card']]['cost'] if a['t'] == 'bld' else 0)
        if p.designing:
            committed += CARDS[p.designing['card']]['cost']
        return p.money + inc - committed

    # ----- 評価 -----
    def eval_build(self, g, p, ob, card, x, land, reserved):
        cd = CARDS[card]
        r = g.round
        v = -MONEY_W * cd['cost']
        tr = cd['traits']
        # 道を伸ばす余地をつぶす置き方を避ける
        if self.avoid_seal and g.round < ROUNDS:
            before = len(reach(ob))
            ob[x] = {'k': 'bld', 'o': p.pid, 'card': card, 'ten': []}
            after = len(reach(ob))
            ob[x] = None
            loss = before - after - 1
            v -= 0.6 * loss
            if after == 0 and before > 1:
                v -= 5
        if 'green' in tr:
            for y in NB[x]:
                w = ob[y]
                if is_bld(w) and CARDS[w['card']]['sys'] == 'house':
                    v += 0.8 if w['o'] == p.pid else -0.6
                elif w is None:
                    v += 0.25
        if 'poll' in tr:
            for y in NB[x]:
                w = ob[y]
                if is_bld(w) and CARDS[w['card']]['sys'] == 'house':
                    v += -0.8 if w['o'] == p.pid else 0.6
        if cd['sys'] == 'public':
            return v + cd['pts']
        # 入居の見込み
        ob[x] = {'k': 'bld', 'o': p.pid, 'card': card, 'ten': []}
        opts = []
        res = list(reserved)
        srcs = [(0, g.pool)] + [(i + 1, lst) for i, lst in enumerate(g.previews)]
        for ahead, lst in srcs:
            for t in lst:
                if t in res:
                    res.remove(t)
                    continue
                if not tenant_ok(ob, t, x):
                    continue
                rent = TENANTS[t][1]
                # ahead ラウンド後に募集へ入る入居者。建物が建つのは land。
                d = land - (r + ahead)
                if ahead == 0:
                    pr = 0.85 if d == 0 else (0.5 if d == 1 else 0.1)
                    rounds = ROUNDS - land
                else:
                    if d < 0:
                        pr = 0.5 if CFG['autofill'] else 0.0
                    else:
                        pr = 0.6 if d == 0 else (0.35 if d == 1 else 0.1)
                    rounds = max(0, ROUNDS - max(land, r + ahead))
                opts.append((pr * (rent * rounds * MONEY_W + 0.01), pr, rent, rounds, t))
        # まだ見えていない入居者の見込み(山の構成から見積もる)
        after = ROUNDS - land
        pg, avg_rent = 0.0, 0.0
        if after > 0:
            tot = qn = rs = 0
            for t, n in TENANT_DECK.items():
                tot += n
                if tenant_ok(ob, t, x):
                    qn += n
                    rs += n * TENANTS[t][1]
            if qn:
                avg_rent = rs / qn
                pg = 1 - (1 - 0.5 * qn / tot) ** (CFG['arrivals'] * after)
        ob[x] = None
        opts.sort(reverse=True)
        chosen = opts[:cd['slots']]
        probs = [o[1] for o in chosen]
        rentv = sum(o[1] * o[2] * o[3] for o in chosen)
        left = cd['slots'] - len(chosen)
        for i in range(left):
            q = pg * (0.7 ** (i + len(chosen)))
            probs.append(q)
            rentv += q * avg_rent * max(0, after - 1) * 0.6
        p_none = 1.0
        for q in probs:
            p_none *= (1 - q)
        p_any = 1 - p_none
        pts = cd['pts']
        if cd['sys'] == 'house':
            for y in NB[x]:
                w = ob[y]
                if is_bld(w):
                    t2 = CARDS[w['card']]['traits']
                    if 'green' in t2:
                        pts += 1
                    if 'poll' in t2:
                        pts -= 1
            pts = max(0, pts)
        v += pts * p_any + MONEY_W * rentv
        return v, [o[4] for o in chosen]

    def eval_road(self, g, p, ob, x, conn):
        before = {y for y in CELLS if ob[y] is None and served(ob, y, conn)}
        ob[x] = {'k': 'road', 'o': p.pid}
        conn2 = connected_roads(ob)
        after = {y for y in CELLS if ob[y] is None and served(ob, y, conn2)}
        ob[x] = None
        opened = len(after - before)
        adj_b = sum(1 for y in NB[x] if is_bld(ob[y]))
        adj_e = sum(1 for y in NB[x] if ob[y] is None)
        if g.round == ROUNDS:
            return adj_b - MONEY_W
        w = 0.8 if len(before) - 1 < 2 else 0.25
        return adj_b * 1.0 + opened * w + 0.15 * adj_e - MONEY_W

    # ----- 設計フェイズ -----
    def design(self, g, p):
        r = g.round
        merge_now = r in self.merge_rounds and p.money >= CFG['merge_fee']
        ap = CFG['ap'] - (CFG['merge_ap'] if merge_now else 0)
        self.plan(g, p, ap)
        return merge_now

    def plan(self, g, p, ap):
        r = g.round
        m = self.next_merge(r)
        if p.designing:
            use = min(ap, p.designing['left'])
            p.designing['left'] -= use
            ap -= use
            if p.designing['left'] == 0:
                p.blueprint.append({'t': 'bld', 'card': p.designing['card'], 'cell': p.designing['cell']})
                p.designing = None
        reserved = []
        first = True
        while ap > 0:
            ob, _ = overlay(g.board, p.pid, p.blueprint, p.designing)
            conn = connected_roads(ob)
            cands = []
            placeable = False
            sc = CFG['ap_scale']
            for card in set(p.hand):
                cd = CARDS[card]
                if cd['ap'] * sc > ap:
                    if p.designing is not None:
                        continue
                    land = self.landing(r, ap, cd['ap'] * sc)
                    if land is None:
                        continue
                else:
                    land = m
                bud = self.budget_at(g, p, land)
                for x in CELLS:
                    if ob[x] is None and bld_legal(ob, card, x, conn):
                        placeable = True
                        if cd['cost'] > bud:
                            continue
                        ev = self.eval_build(g, p, ob, card, x, land, reserved)
                        if isinstance(ev, tuple):
                            v, tens = ev
                        else:
                            v, tens = ev, []
                        cands.append((v / cd['ap'], 'bld', card, x, tens))
            bud = self.budget_at(g, p, m)
            if bud >= 1 and ap >= sc:
                for x in CELLS:
                    if ob[x] is None and road_legal(ob, x, conn):
                        cands.append((self.eval_road(g, p, ob, x, conn), 'road', None, x, []))
            queued = {a['i'] for a in p.blueprint if a['t'] == 'con'}
            for i in range(len(CONTRACTS)):
                if ap >= sc and g.contract_owner[i] is None and i not in queued and contract_ok(ob, p.pid, i):
                    cands.append((4 * (0.9 if m == r else 0.6), 'con', i, None, []))
            if first:
                first = False
                if p.hand and not placeable:
                    g.st['stuck_rounds'] += 1
                g.st['design_rounds'] += 1
            if not cands:
                break
            cands.sort(key=lambda c: c[0], reverse=True)
            v, kind, card, x, tens = cands[0]
            if v < THRESH:
                break
            if kind == 'road':
                p.blueprint.append({'t': 'road', 'cell': x})
                ap -= sc
            elif kind == 'con':
                p.blueprint.append({'t': 'con', 'i': card})
                ap -= sc
            else:
                cd = CARDS[card]
                p.hand.remove(card)
                reserved.extend(tens)
                if cd['ap'] * sc <= ap:
                    p.blueprint.append({'t': 'bld', 'card': card, 'cell': x})
                    ap -= cd['ap'] * sc
                else:
                    p.designing = {'card': card, 'cell': x, 'left': cd['ap'] * sc - ap}
                    ap = 0
        g.st['ap_unused'] += ap

    def bid(self, g, p):
        return self.bid_amount

    # ----- 着工時 -----
    def keep(self, g, p, a):
        """成立する建物を建てるか。最終ラウンドに入居者の当てがなければ自分から撤回する。"""
        cd = CARDS[a['card']]
        if cd['sys'] == 'public':
            return True
        ev = self.eval_build(g, p, g.board, a['card'], a['cell'], g.round, [])
        v = ev[0] if isinstance(ev, tuple) else ev
        return v > 0

    def resolve(self, g, p, a):
        b = g.board
        conn = connected_roads(b)
        idx = next(i for i, q in enumerate(p.blueprint) if q is a)
        later = p.blueprint[idx + 1:]
        if a['t'] == 'road':
            deps = [q['cell'] for q in later if q['t'] in ('road', 'bld')]
            best, bx = 0, None
            for x in CELLS:
                if road_legal(b, x, conn):
                    s = sum(1 for c in deps if c in NB[x])
                    if s > best:
                        best, bx = s, x
            if bx is not None and p.money >= 1 + REDESIGN_COST:
                return ('redesign', bx)
            v = b[a['cell']]
            need = sum(1 for c in deps if c in NB[a['cell']])
            if is_bld(v) and v['o'] != p.pid and need >= 2:
                fee = CARDS[v['card']]['cost'] + EVICT_PREMIUM
                if p.money >= 1 + fee + 3:
                    return ('evict',)
            return ('withdraw',)
        cd = CARDS[a['card']]
        best, bx = THRESH, None
        if p.money >= cd['cost'] + REDESIGN_COST:
            for x in CELLS:
                if bld_legal(b, a['card'], x, conn):
                    ev = self.eval_build(g, p, b, a['card'], x, g.round, [])
                    v = ev[0] if isinstance(ev, tuple) else ev
                    if v > best:
                        best, bx = v, x
        if bx is not None:
            return ('redesign', bx)
        v = b[a['cell']]
        if is_bld(v) and v['o'] != p.pid and cd['pts'] >= 5:
            fee = CARDS[v['card']]['cost'] + EVICT_PREMIUM
            if p.money >= cd['cost'] + fee:
                return ('evict',)
        return ('withdraw',)

    def choose_tenant(self, g, p, pairs):
        return max(pairs, key=lambda q: q[0])


class AdaptiveBot(IntervalBot):
    """着工するかどうかを毎ラウンド状況で決める。
    mode='bld'   : 図面に建物か公募が1つでもあれば着工する
    mode='tenant': いま迎えられる入居者がいる建物、公共の建物、公募のどれかがあれば着工する
    """
    def __init__(self, mode='tenant', **kw):
        super().__init__(1, **kw)
        self.mode = mode
        self.name = 'AD-' + mode

    def worth(self, g, p):
        if self.mode == 'bld':
            return any(a['t'] in ('bld', 'con') for a in p.blueprint)
        ob, status = overlay(g.board, p.pid, p.blueprint)
        for a, ok in zip(p.blueprint, status):
            if not ok:
                continue
            if a['t'] == 'con':
                return True
            if a['t'] == 'bld':
                if CARDS[a['card']]['sys'] == 'public':
                    return True
                if any(tenant_ok(ob, t, a['cell']) for t in g.pool):
                    return True
        # 前から空いている建物に、いま迎えられる入居者がいる場合も着工する価値はない(着工しなくても埋まる)
        return False

    def design(self, g, p):
        r = g.round
        if p.money < CFG['merge_fee']:
            self.plan(g, p, CFG['ap'])
            return False
        self.plan(g, p, CFG['ap'] - CFG['merge_ap'])
        if r == ROUNDS or self.worth(g, p):
            return True
        self.plan(g, p, CFG['merge_ap'])
        return False


class NullBot(IntervalBot):
    """何もしない"""
    def __init__(self):
        super().__init__(6)
        self.name = 'NULL'

    def design(self, g, p):
        return False
