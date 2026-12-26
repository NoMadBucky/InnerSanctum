"""Check printed games and replay the recorded showcase with a second referee.

Run from any directory: python3 -B .../simulation/check.py
"""
import csv
from collections import Counter
from itertools import product
from pathlib import Path

import season

ROOT = Path(__file__).resolve().parent
ORCHARD = ("=sBA", "s=BA", "AAxB", "BBA-")
OUTCOMES = {"=": "shared", "x": "ruin", "-": "draw", "A": "A", "B": "B", "s": "slip"}
VESSELS = ((5, 4, 0), (3, 3, 1), (1, 2, 0))
GROUPS = ((0, 1, 0), (2, 3, 4), (1, 3, 5))


def bell(first, die, second=False):
    x, y = ("LPDB".index(v) for v in first)
    if die in (4, 5) and x < 2 and y < 2:
        y = 1 - y
    result = OUTCOMES[ORCHARD[x][y]]
    return "ruin" if second and result == "slip" else result


def passage(orders):
    v = g = strain = 0
    for order in orders:
        assert strain < 2
        x, y = "FHD".index(order[0]), "OSX".index(order[1])
        v += VESSELS[x][y]
        g += GROUPS[x][y]
        strain += order == "FX"
    if strain == 2:
        return "ruin"
    if len(orders) < 3:
        return "continue"
    return {(True, True): "shared", (True, False): "A", (False, True): "B", (False, False): "draw"}[v >= 7, g >= 7]


def verify_tables():
    for die in range(1, 7):
        counter = Counter()
        for first in product("LPDB", repeat=2):
            result = bell(first, die)
            counter.update([result] if result != "slip" else
                           [bell(last, die, True) for last in product("LPDB", repeat=2)])
        assert counter == Counter(shared=6, A=15, B=15, draw=3, ruin=7)
    def count(prefix):
        result = passage(prefix)
        if result == "continue":
            return sum((count(prefix + (x + y,)) for x, y in product("FHD", "OSX")), Counter())
        return Counter([result])
    assert count(()) == Counter(shared=118, A=222, B=222, draw=142, ruin=17)
    for amount in range(6001):
        for stake in (80, 100, 120, 125, 150, 160, 200):
            payment = season.transfer(amount, stake)
            assert 0 <= payment <= min(stake, amount)
            assert payment == min(stake, amount if amount <= 25 else 25 if amount <= 51 else amount // 2)
    # A forbidden call on the final level must fail even if the UI hides the Guide.
    class Unavailable:
        def __getitem__(self, key):
            raise AssertionError("attempted to read Guide on the final level")
    for style in season.STYLES:
        decision = season.plan(season.Seat(0, style, "Assembly"), "Ilex2", 2, 500, 0,
                               True, False, 0, 1, 80, 80, Unavailable(), False, None, [0] * 16)
        assert decision["advice"] == "off" and decision["use"] == decision["changed"] == 0


def same(actual, expected):
    assert len(actual) == len(expected)
    for index, (row, item) in enumerate(zip(actual, expected)):
        assert {k: str(v) for k, v in row.items()} == item, index


def verify_showcase(root=ROOT):
    def read(file):
        with (root / file).open(newline="") as stream:
            return list(csv.DictReader(stream))
    travellers, game, answers = read("Travellers.csv"), read("Season.csv"), read("Advice.csv")
    assert len(travellers) == 24 and len(answers) == len(game) * 2
    cash = {item["seal"]: 250 for item in travellers}
    cards = {item["seal"]: {f"M{n}"} for n, item in enumerate(travellers)}
    rank = dict.fromkeys(cash, 1)
    used = set()
    last_id = 0
    for idx, row in enumerate(game):
        mid = int(row["id"])
        assert mid > last_id
        last_id = mid
        t, die = int(row["round"]), int(row["draw"])
        names = [row[f"{side}_seal"] for side in "AB"]
        assert names[0][:-1] != names[1][:-1]
        assert (t == 40) == (row["level"] == "Final")
        stakes = ((80, 100), (100, 125), (120, 150), (160, 200))
        stake = stakes[min(4, *(rank[name] for name in names)) - 1]
        orders = row["orders"].split("/")
        if row["site"] == "Orchard":
            result = bell(orders[0], die)
            assert len(orders) == (2 if result == "slip" else 1)
            if result == "slip":
                result = bell(orders[1], die, True)
        else:
            result = passage(orders)
        assert row["outcome"] == result
        for k, name in enumerate(names):
            side = "AB"[k]
            assert (name, t) not in used
            used.add((name, t))
            assert int(row[side + "_before"]) == cash[name]
            assert int(row[side + "_rank"]) == rank[name]
            rank[name] = int(row[side + "_active"])
            assert row[side + "_exposed"] in (cards[name] or {""})
            assert bool(row[side + "_prize"]) == (result == "shared")
            if row[side + "_prize"] and not row[side + "_prize"].startswith("lots:"):
                cards[name].add(row[side + "_prize"])
            if t == 40:
                assert row[side + "_guide"] == "off" and row[side + "_considered"] == "0"
                assert "Guide: off." in answers[2 * idx + k]["prompt"]
        if result in ("A", "B"):
            win = int(result == "B")
            winner, loser = names[win], names[1 - win]
            cap = max(25, cash[loser] // 2)
            delta = min(cash[loser], cap, stake[int(row[result + "_target"])])
            assert delta == int(row["transfer"])
            cash[winner] += delta
            cash[loser] -= delta
            captured = row["captured"]
            assert captured == row["AB"[1 - win] + "_exposed"]
            if captured:
                cards[loser].remove(captured)
                cards[winner].add(captured)
        else:
            assert row["transfer"] == "0" and row["captured"] == ""
        for k, giver in enumerate(names):
            value = int(row["AB"[k] + "_gave"])
            assert value in (0, 15) and value <= cash[giver]
            cash[giver] -= value
            cash[names[1-k]] += value
        assert sum(cash.values()) == 6000 and min(cash.values()) >= 0
        assert len(set.union(*cards.values())) == sum(map(len, cards.values()))
        for k, name in enumerate(names):
            assert int(row["AB"[k] + "_after"]) == cash[name]
            assert int(row["AB"[k] + "_nation"]) == cash[name[:-1]+"1"] + cash[name[:-1]+"2"]
    for row in travellers:
        assert int(row["light"]) == cash[row["seal"]]
        assert int(row["cards"]) == len(cards[row["seal"]])
    adviser = season.Adviser(archive=root / "Advice.csv")
    trace = []
    seats, results = season.season(261226, season.read_guide(ROOT / "Guide.csv"), adviser=adviser, log=trace)
    adviser.close()
    same(trace, game)
    same(season.summary(seats), travellers)
    print("Showcase: independent order and ledger replay plus exact input and output replay passed.", dict(results))


def verify_batch():
    worlds = season.table(ROOT / "Worlds.csv")
    assert len(worlds) == 600
    assert len({(r["seed"], r["guide"], r["consent"]) for r in worlds}) == 600
    for row in worlds:
        assert int(row["matches"]) + int(row["practice"]) == 456
        assert int(row["matches"]) == sum(int(row[key]) for key in ("A", "B", "draw", "shared", "ruin"))
        assert int(row["changed"]) <= int(row["used"]) <= int(row["asked"])
        if row["guide"] == "off":
            assert row["asked"] == "0"
        if row["guide"] in ("off", "both"):
            assert row["included_gain"] == "0"
    print("600 matched scripted worlds passed.")


if __name__ == "__main__":
    verify_tables()
    verify_batch()
    verify_showcase()
