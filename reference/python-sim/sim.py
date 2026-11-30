"""分岐と合流(仮題) 2人検証版 シミュレータ

ルール書「2人検証版」タブに対応する。
盤面 5x5、駅 c1、6ラウンド、行動力3、手札7枚、建物が建つたびに1枚引く。
"""
import random
from collections import Counter, defaultdict

R, C = 5, 5
STATION = (2, 0)
CELLS = [(r, c) for r in range(R) for c in range(C)]
ROUNDS = 6
HAND_SIZE = 7
CONTRACT_PTS = 4
REDESIGN_COST = 1
EVICT_PREMIUM = 2

# 調整つまみ。既定値はルール書の2人検証版。
DEFAULT_CFG = dict(
    ap=3,               # 1ラウンドの行動力
    merge_ap=1,         # 着工の宣言に使う行動力
    base_income=2,
    start_money=8,
    arrivals=2,         # 毎ラウンドに来る入居者(人数ぶん)
    pool_cap=4,         # 募集の上限(人数の2倍)
    tenant_deck_mult=1,
    preview_rounds=1,   # 予告が何ラウンド先まで見えるか
    autofill=True,      # 空きは着工しなくても埋まる
    bundle_from=0,      # 1回の着工でこの数以上の建物が建ったらボーナス(0は無効)
    bundle_pts=0,
    no_seal=False,      # 道を伸ばせる区画を0にする建物を禁止する
    vacant_pts=0.0,     # 空き家の得点の割合(0なら0点)
    ap_scale=1,         # 行動の重さの倍率(着工コストを細かく刻むための道具)
    merge_fee=0,        # 着工の宣言に払う資金
)
CFG = dict(DEFAULT_CFG)


def set_cfg(**kw):
    CFG.clear()
    CFG.update(DEFAULT_CFG)
    for k, v in kw.items():
        assert k in DEFAULT_CFG, k
        CFG[k] = v


def dist(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


NB = {x: [y for y in CELLS if dist(x, y) == 1] for x in CELLS}
W2 = {x: [y for y in CELLS if 0 < dist(x, y) <= 2] for x in CELLS}
DST = {x: dist(x, STATION) for x in CELLS}

# 系統, 費用, 行動数, 立地条件, 受け入れ人数, 得点, 特性
CARDS = {
    '長屋':     dict(sys='house',   cost=2, ap=1, cond=None,           slots=1, pts=2, traits=frozenset()),
    'アパート': dict(sys='house',   cost=5, ap=2, cond=None,           slots=2, pts=4, traits=frozenset()),
    '邸宅':     dict(sys='house',   cost=6, ap=2, cond='adj_green',    slots=1, pts=5, traits=frozenset({'view'})),
    'タワー':   dict(sys='house',   cost=9, ap=4, cond='st3',          slots=4, pts=8, traits=frozenset({'view', 'large'})),
    '商店':     dict(sys='shop',    cost=3, ap=1, cond=None,           slots=1, pts=2, traits=frozenset()),
    '市場':     dict(sys='shop',    cost=5, ap=2, cond='road2',        slots=2, pts=3, traits=frozenset({'draw'})),
    '百貨店ビル': dict(sys='shop',  cost=8, ap=3, cond='st2',          slots=2, pts=6, traits=frozenset({'draw', 'large'})),
    '町工場':   dict(sys='factory', cost=3, ap=1, cond=None,           slots=1, pts=1, traits=frozenset({'poll'})),
    '倉庫':     dict(sys='factory', cost=4, ap=2, cond='st3',          slots=1, pts=3, traits=frozenset()),
    '大工場':   dict(sys='factory', cost=8, ap=3, cond='no_adj_house', slots=2, pts=5, traits=frozenset({'poll', 'large'})),
    '公園':     dict(sys='public',  cost=2, ap=1, cond=None,           slots=0, pts=1, traits=frozenset({'green'})),
    '図書館':   dict(sys='public',  cost=5, ap=2, cond='st3',          slots=0, pts=4, traits=frozenset({'green'})),
}
DECK = {'長屋': 6, 'アパート': 4, '邸宅': 2, 'タワー': 2, '商店': 5, '市場': 3, '百貨店ビル': 2,
        '町工場': 4, '倉庫': 3, '大工場': 2, '公園': 5, '図書館': 2}

# 種類(入る系統), 家賃, 好み
TENANTS = {
    '学生':     ('house', 1, None),
    '会社員':   ('house', 2, 'st3'),
    '家族':     ('house', 2, 'adj_green'),
    '職人':     ('house', 2, 'fac2'),
    '資産家':   ('house', 4, 'view_nopoll2'),
    '雑貨屋':   ('shop', 1, None),
    '八百屋':   ('shop', 2, 'res2'),
    '喫茶店':   ('shop', 2, 'adj_green'),
    '百貨店':   ('shop', 4, 'draw_st2'),
    '町工場主': ('factory', 2, None),
    '問屋':     ('factory', 3, 'st3'),
    '製作所':   ('factory', 4, 'large_res3'),
}
# 入居者の山の枚数はルール書に未記載。検証用の仮定。
TENANT_DECK = {'学生': 4, '会社員': 3, '家族': 3, '職人': 1, '資産家': 1,
               '雑貨屋': 2, '八百屋': 2, '喫茶店': 1, '百貨店': 1,
               '町工場主': 3, '問屋': 2, '製作所': 1}

CONTRACTS = ['駅前商店街', '緑の住宅地', '工業団地']


# ---------- 盤面 ----------
def new_board():
    b = {x: None for x in CELLS}
    b[STATION] = {'k': 'station'}
    return b


def copy_board(b):
    nb = {}
    for x, v in b.items():
        if v is None or v['k'] != 'bld':
            nb[x] = v
        else:
            nb[x] = {'k': 'bld', 'o': v['o'], 'card': v['card'], 'ten': list(v['ten'])}
    return nb


def connected_roads(b):
    """駅までつながった道の集合"""
    seen = set()
    stack = [y for y in NB[STATION] if b[y] is not None and b[y]['k'] == 'road']
    while stack:
        x = stack.pop()
        if x in seen:
            continue
        seen.add(x)
        for y in NB[x]:
            if y not in seen and b[y] is not None and b[y]['k'] == 'road':
                stack.append(y)
    return seen


def served(b, x, conn=None):
    if conn is None:
        conn = connected_roads(b)
    if STATION in NB[x]:
        return True
    return any(y in conn for y in NB[x])


def is_bld(v):
    return v is not None and v['k'] == 'bld'


def reach(b, conn=None):
    """これから道を伸ばせば届きうる空き地の集合"""
    if conn is None:
        conn = connected_roads(b)
    start = [y for y in CELLS if b[y] is None and served(b, y, conn)]
    seen = set(start)
    stack = list(start)
    while stack:
        x = stack.pop()
        for y in NB[x]:
            if b[y] is None and y not in seen:
                seen.add(y)
                stack.append(y)
    return seen


def cond_ok(b, card, x):
    cond = CARDS[card]['cond']
    if cond is None:
        return True
    if cond == 'adj_green':
        return any(is_bld(b[y]) and 'green' in CARDS[b[y]['card']]['traits'] for y in NB[x])
    if cond == 'st3':
        return DST[x] <= 3
    if cond == 'st2':
        return DST[x] <= 2
    if cond == 'road2':
        return sum(1 for y in NB[x] if b[y] is not None and b[y]['k'] == 'road') >= 2
    if cond == 'no_adj_house':
        return not any(is_bld(b[y]) and CARDS[b[y]['card']]['sys'] == 'house' for y in NB[x])
    raise ValueError(cond)


def bld_legal(b, card, x, conn=None):
    if not (b[x] is None and served(b, x, conn) and cond_ok(b, card, x)):
        return False
    if CFG['no_seal']:
        b[x] = {'k': 'bld', 'o': -1, 'card': card, 'ten': []}
        c2 = connected_roads(b)
        frontier = any(b[y] is None and served(b, y, c2) for y in CELLS)
        empty = any(b[y] is None for y in CELLS)
        b[x] = None
        if empty and not frontier:
            return False
    return True


def road_legal(b, x, conn=None):
    return b[x] is None and served(b, x, conn)


def residents_within2(b, x):
    n = 0
    for y in W2[x]:
        v = b[y]
        if is_bld(v) and CARDS[v['card']]['sys'] == 'house':
            n += len(v['ten'])
    return n


def tenant_ok(b, tenant, x):
    v = b[x]
    if not is_bld(v):
        return False
    cd = CARDS[v['card']]
    sysm, rent, pref = TENANTS[tenant]
    if cd['sys'] != sysm or len(v['ten']) >= cd['slots']:
        return False
    if pref is None:
        return True
    if pref == 'st3':
        return DST[x] <= 3
    if pref == 'adj_green':
        return any(is_bld(b[y]) and 'green' in CARDS[b[y]['card']]['traits'] for y in NB[x])
    if pref == 'fac2':
        return any(is_bld(b[y]) and CARDS[b[y]['card']]['sys'] == 'factory' for y in W2[x])
    if pref == 'view_nopoll2':
        return 'view' in cd['traits'] and not any(
            is_bld(b[y]) and 'poll' in CARDS[b[y]['card']]['traits'] for y in W2[x])
    if pref == 'res2':
        return residents_within2(b, x) >= 2
    if pref == 'draw_st2':
        return 'draw' in cd['traits'] and DST[x] <= 2
    if pref == 'large_res3':
        return 'large' in cd['traits'] and residents_within2(b, x) >= 3
    raise ValueError(pref)


def contract_ok(b, pid, i):
    mine = [(x, v) for x, v in b.items() if is_bld(v) and v['o'] == pid]
    if i == 0:   # 駅前商店街: 駅から2区画以内に自分の店2
        return sum(1 for x, v in mine if CARDS[v['card']]['sys'] == 'shop' and DST[x] <= 2) >= 2
    if i == 1:   # 緑の住宅地: 緑に隣接する自分の住宅3
        n = 0
        for x, v in mine:
            if CARDS[v['card']]['sys'] == 'house' and any(
                    is_bld(b[y]) and 'green' in CARDS[b[y]['card']]['traits'] for y in NB[x]):
                n += 1
        return n >= 3
    if i == 2:   # 工業団地: 隣り合う自分の工場2
        fac = {x for x, v in mine if CARDS[v['card']]['sys'] == 'factory'}
        return any(y in fac for x in fac for y in NB[x])
    raise ValueError(i)


# ---------- 重ね図(図面を現在の街に重ねる) ----------
def overlay(board, pid, blueprint, designing=None):
    """図面を先頭から重ねた盤面と、各行動の成否を返す。費用は見ない。"""
    b = copy_board(board)
    status = []
    for a in blueprint:
        ok = False
        if a['t'] == 'road':
            if road_legal(b, a['cell']):
                b[a['cell']] = {'k': 'road', 'o': pid}
                ok = True
        elif a['t'] == 'bld':
            if bld_legal(b, a['card'], a['cell']):
                b[a['cell']] = {'k': 'bld', 'o': pid, 'card': a['card'], 'ten': []}
                ok = True
        elif a['t'] == 'con':
            ok = contract_ok(b, pid, a['i'])
        status.append(ok)
    if designing is not None:
        if bld_legal(b, designing['card'], designing['cell']):
            b[designing['cell']] = {'k': 'bld', 'o': pid, 'card': designing['card'], 'ten': []}
    return b, status


# ---------- ゲーム本体 ----------
class Player:
    def __init__(self, pid, bot):
        self.pid = pid
        self.bot = bot
        self.money = CFG['start_money']
        self.bonus = 0
        self.hand = []
        self.blueprint = []      # 描き終えた行動(順番つき)
        self.designing = None    # {'card','cell','left'}
        self.contracts = []


class Game:
    def __init__(self, bots, seed, marker=0, log=None):
        self.rng = random.Random(seed)
        self.board = new_board()
        self.players = [Player(0, bots[0]), Player(1, bots[1])]
        self.marker = marker
        self.deck = [c for c, n in DECK.items() for _ in range(n)]
        self.rng.shuffle(self.deck)
        self.tdeck = [t for t, n in TENANT_DECK.items() for _ in range(n * CFG['tenant_deck_mult'])]
        self.rng.shuffle(self.tdeck)
        self.pool = [self.tdeck.pop() for _ in range(CFG['arrivals'])]
        # previews[0] が次のラウンドに来る入居者
        self.previews = [[self.tdeck.pop() for _ in range(CFG['arrivals'])] for _ in range(CFG['preview_rounds'])]
        self.contract_owner = [None] * len(CONTRACTS)
        self.round = 0
        self.log = log
        self.st = Counter()
        self.built = Counter()
        self.seen = Counter()
        for p in self.players:
            for _ in range(HAND_SIZE):
                self.draw(p)
        self.st['tenants_entered'] += len(self.pool)

    def say(self, *a):
        if self.log is not None:
            self.log.append(' '.join(str(x) for x in a))

    def draw(self, p):
        if self.deck:
            c = self.deck.pop()
            p.hand.append(c)
            self.seen[c] += 1
            return c
        self.st['deck_empty_draw'] += 1
        return None

    def rents(self, pid):
        return sum(TENANTS[t][1] for v in self.board.values() if is_bld(v) and v['o'] == pid for t in v['ten'])

    # ----- 1ラウンド -----
    def play(self):
        for r in range(1, ROUNDS + 1):
            self.round = r
            self.say(f'--- ラウンド{r} 募集={self.pool} 予告={self.previews} マーカー=P{self.marker}')
            declare = []
            for p in self.players:
                d = p.bot.design(self, p)
                declare.append(d)
                self.say(f'P{p.pid} 設計: 図面{len(p.blueprint)}件 設計中={p.designing} 着工宣言={d} 手札={p.hand} 資金={p.money}')
            for i in (0, 1):
                if declare[i] and CFG['merge_fee']:
                    self.players[i].money -= CFG['merge_fee']
            order = [i for i in (0, 1) if declare[i]]
            if len(order) == 2:
                self.st['both_merge'] += 1
                bids = [self.players[i].bot.bid(self, self.players[i]) for i in (0, 1)]
                bids = [max(0, min(bids[i], self.players[i].money)) for i in (0, 1)]
                if bids[0] != bids[1]:
                    first = 0 if bids[0] > bids[1] else 1
                else:
                    first = self.marker
                    self.marker = 1 - self.marker
                self.players[first].money -= bids[first]
                self.players[1 - first].money += bids[first]
                order = [first, 1 - first]
                self.say(f'入札 {bids} 先={first}')
            for i in order:
                self.merge(self.players[i])
            if CFG['autofill']:
                self.fill_vacancies()
            if 'sealed_round' not in self.st:
                conn = connected_roads(self.board)
                frontier = sum(1 for x in CELLS if road_legal(self.board, x, conn))
                empty = sum(1 for x in CELLS if self.board[x] is None)
                if frontier == 0 and empty > 0:
                    self.st['sealed_round'] = r
                    self.st['sealed_empty'] = empty
                    if r <= ROUNDS - 2:
                        self.st['sealed_early'] = 1
            if r < ROUNDS:
                self.income()
        return self.score()

    # ----- 着工 -----
    def merge(self, p):
        self.st['merges'] += 1
        earlier_fail = False
        built_now = 0
        for a in p.blueprint:
            b = self.board
            if a['t'] == 'road':
                if not p.money >= 1:
                    self.st['conf_cost'] += 1
                    earlier_fail = True
                    continue
                if road_legal(b, a['cell']):
                    self.place_road(p, a['cell'])
                    continue
                # 衝突
                v = b[a['cell']]
                if v is not None and v['k'] == 'road':
                    self.st['conf_road_on_road'] += 1   # 撤回してもつながりは保たれる
                    continue
                self.count_conflict(b, a['cell'], None, earlier_fail)
                res = p.bot.resolve(self, p, a)
                if not self.apply_resolution(p, a, res):
                    earlier_fail = True
            elif a['t'] == 'bld':
                cd = CARDS[a['card']]
                if p.money < cd['cost']:
                    self.st['conf_cost'] += 1
                    self.withdraw(p, a)
                    earlier_fail = True
                    continue
                if bld_legal(b, a['card'], a['cell']):
                    if p.bot.keep(self, p, a):
                        self.place_bld(p, a['card'], a['cell'])
                        built_now += 1
                    else:
                        self.st['voluntary_withdraw'] += 1
                        self.withdraw(p, a)
                        earlier_fail = True
                    continue
                self.count_conflict(b, a['cell'], a['card'], earlier_fail)
                res = p.bot.resolve(self, p, a)
                if self.apply_resolution(p, a, res):
                    built_now += 1
                else:
                    earlier_fail = True
            elif a['t'] == 'con':
                if self.contract_owner[a['i']] is None and contract_ok(b, p.pid, a['i']):
                    self.contract_owner[a['i']] = p.pid
                    p.contracts.append(a['i'])
                    self.say(f'P{p.pid} 公募 {CONTRACTS[a["i"]]} を得る')
                else:
                    self.st['conf_contract'] += 1
                    if earlier_fail:
                        self.st['cascade'] += 1
        p.blueprint = []
        if CFG['bundle_from'] and built_now >= CFG['bundle_from']:
            p.bonus += CFG['bundle_pts']
            self.st['bundles'] += 1
        self.take_tenants(p, all_slots=True)

    def count_conflict(self, b, cell, card, earlier_fail):
        v = b[cell]
        if v is not None:
            self.st['conf_position'] += 1
        elif not served(b, cell):
            self.st['conf_connection'] += 1
            if earlier_fail:
                self.st['cascade'] += 1
        else:
            self.st['conf_condition'] += 1
            if earlier_fail:
                self.st['cascade'] += 1

    def withdraw(self, p, a):
        if a['t'] == 'bld':
            p.hand.append(a['card'])
        self.st['withdraw'] += 1
        self.say(f'P{p.pid} 撤回 {a}')

    def apply_resolution(self, p, a, res):
        """res: ('withdraw',) / ('redesign', cell) / ('evict',)。成立したら True。"""
        b = self.board
        cost = 1 if a['t'] == 'road' else CARDS[a['card']]['cost']
        if res[0] == 'redesign':
            x = res[1]
            legal = road_legal(b, x) if a['t'] == 'road' else bld_legal(b, a['card'], x)
            if legal and p.money >= cost + REDESIGN_COST:
                p.money -= REDESIGN_COST
                self.st['redesign'] += 1
                self.say(f'P{p.pid} 設計変更 {a} -> {x}')
                if a['t'] == 'road':
                    self.place_road(p, x)
                else:
                    self.place_bld(p, a['card'], x)
                return True
        if res[0] == 'evict':
            x = a['cell']
            v = b[x]
            if is_bld(v) and v['o'] != p.pid:
                fee = CARDS[v['card']]['cost'] + EVICT_PREMIUM
                if p.money >= cost + fee:
                    owner = self.players[v['o']]
                    # 撤去後に条件を満たすか確かめる
                    b[x] = None
                    legal = road_legal(b, x) if a['t'] == 'road' else bld_legal(b, a['card'], x)
                    if legal:
                        p.money -= fee
                        owner.money += fee
                        owner.hand.append(v['card'])
                        self.pool.extend(v['ten'])
                        self.st['evict'] += 1
                        self.st['evict_fee'] += fee
                        self.say(f'P{p.pid} 立ち退き {v["card"]}@{x} 料{fee}')
                        if a['t'] == 'road':
                            self.place_road(p, x)
                        else:
                            self.place_bld(p, a['card'], x)
                        return True
                    b[x] = v
        self.withdraw(p, a)
        return False

    def place_road(self, p, x):
        p.money -= 1
        self.board[x] = {'k': 'road', 'o': p.pid}
        self.st['roads'] += 1
        self.say(f'P{p.pid} 道 {x}')

    def place_bld(self, p, card, x):
        p.money -= CARDS[card]['cost']
        self.board[x] = {'k': 'bld', 'o': p.pid, 'card': card, 'ten': []}
        self.built[card] += 1
        self.st['buildings'] += 1
        got = self.draw(p)
        self.say(f'P{p.pid} 建設 {card}@{x} 引き={got}')

    # ----- 入居 -----
    def eligible_pairs(self, pid):
        out = []
        for x, v in self.board.items():
            if is_bld(v) and v['o'] == pid and len(v['ten']) < CARDS[v['card']]['slots']:
                for t in set(self.pool):
                    if tenant_ok(self.board, t, x):
                        out.append((TENANTS[t][1], t, x))
        return out

    def take_one(self, p):
        pairs = self.eligible_pairs(p.pid)
        if not pairs:
            return False
        choice = p.bot.choose_tenant(self, p, pairs)
        if choice is None:
            return False
        _, t, x = choice
        self.pool.remove(t)
        self.board[x]['ten'].append(t)
        self.st['housed'] += 1
        self.say(f'P{p.pid} 入居 {t} -> {self.board[x]["card"]}@{x}')
        return True

    def take_tenants(self, p, all_slots):
        while self.take_one(p):
            if not all_slots:
                break

    def fill_vacancies(self):
        order = [self.marker, 1 - self.marker]
        active = [True, True]
        while any(active):
            for i in order:
                if active[i]:
                    active[i] = self.take_one(self.players[i])

    # ----- 収入 -----
    def income(self):
        for p in self.players:
            p.money += CFG['base_income'] + self.rents(p.pid)
        arriving = self.previews.pop(0)
        self.pool.extend(arriving)
        self.st['tenants_entered'] += len(arriving)
        self.previews.append([self.tdeck.pop() for _ in range(min(CFG['arrivals'], len(self.tdeck)))])
        while len(self.pool) > CFG['pool_cap']:
            gone = self.pool.pop(0)
            self.st['departed'] += 1
            self.say(f'去る {gone}')

    # ----- 得点 -----
    def score(self):
        b = self.board
        res = []
        for p in self.players:
            pts_b = 0
            pts_adj = 0
            pts_road = 0
            slots = filled = 0
            for x, v in b.items():
                if v is None:
                    continue
                if v['k'] == 'road' and v['o'] == p.pid:
                    pts_road += sum(1 for y in NB[x] if is_bld(b[y]))
                if is_bld(v) and v['o'] == p.pid:
                    cd = CARDS[v['card']]
                    slots += cd['slots']
                    filled += len(v['ten'])
                    if cd['sys'] == 'public':
                        pts_b += cd['pts']
                    elif not v['ten']:
                        pts_b += cd['pts'] * CFG['vacant_pts']
                    else:
                        base = cd['pts']
                        if cd['sys'] == 'house':
                            adj = 0
                            for y in NB[x]:
                                if is_bld(b[y]):
                                    tr = CARDS[b[y]['card']]['traits']
                                    if 'green' in tr:
                                        adj += 1
                                    if 'poll' in tr:
                                        adj -= 1
                            new = max(0, base + adj)
                            pts_adj += new - base
                            base = new
                        pts_b += base
            pts_con = CONTRACT_PTS * len(p.contracts)
            pts_money = p.money // 3
            total = pts_b + pts_road + pts_con + pts_money + p.bonus
            res.append(dict(total=total, bld=pts_b, adj=pts_adj, road=pts_road, con=pts_con, bonus=p.bonus,
                            money=pts_money, cash=p.money, slots=slots, filled=filled,
                            hand=len(p.hand)))
        t0, t1 = res[0]['total'], res[1]['total']
        if t0 != t1:
            winner = 0 if t0 > t1 else 1
        elif res[0]['cash'] != res[1]['cash']:
            winner = 0 if res[0]['cash'] > res[1]['cash'] else 1
        else:
            winner = 1 - self.marker
        return winner, res
