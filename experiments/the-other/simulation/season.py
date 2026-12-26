"""Synthetic campaign laboratory for The Others. No app, services or personal data.

The referee owns hidden facts. plan() sees a single delegate's projected evidence.
Repeated experiments consume the saved Guide table; the showcase can additionally
use a local Foundation Models adviser, or replay that adviser's archived answers.
"""
import argparse
import csv
import random
import subprocess
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
PEOPLES = "Fleet Shoal Ilex Venn Orum Vale Brass Nacre Dust Intervals Coasts Stone".split()
AMBITIONS = ("Commonwealth", "Assembly", "Luminary", "All the Light")
GATES = (0, 400, 500, 750, 1000)
STAKES = ((80, 100), (100, 125), (120, 150), (160, 200))
GOODS = "Amber Crystal Mercury Spores Obsidian Silk Salt Aether".split()
HISTORY = ("no record", "kept", "broken", "mixed", "one unverified rumour copied three times")
CROSSING = ((5, 0), (4, 1), (0, 0), (3, 2), (3, 3), (1, 4), (1, 1), (2, 3), (0, 5))
CURRENT = ((1, 1), (1, 1), (1, 1), (1, 2), (2, 1), (2, 2))
# Willingness to pledge; weights for cooperation, attack, protection;
# chance to ask the Guide, heed it if asked, and solve a personal survey.
STYLES = {
    "keeper":   (.90, .48, -.22, -.10, .82, .76, .63),
    "raider":   (.17, -.22, .53, -.12, .32, .30, .70),
    "bluffer":  (.89, -.27, .52, -.06, .48, .42, .62),
    "sentinel": (.39, .01, -.11, .46, .84, .85, .72),
    "broker":   (.79, .31, -.04, .03, .76, .68, .61),
    "reader":   (.56, .02, .03, .02, .67, .63, .85),
}


def table(path):
    with path.open(newline="") as f:
        return list(csv.DictReader(f))


def save(path, rows):
    with path.open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def read_guide(path):
    data = {}
    for row in table(path):
        key = tuple(int(row[f]) for f in ("site", "joint", "history", "traded"))
        data[key] = (row["reading"], row["test"])
    assert len(data) == 40
    return data


def guide_key(joint, history):
    return {1: "promising", 2: "concerning"}.get(history, "unclear") if joint else "unclear"


def transfer(balance, stake):
    return min(balance, stake, max(25, balance // 2))


def charter(civ):
    # Only Fleet and Shoal have named charters; rotate the Fleet schedule for the rest.
    ids = [(civ + i) % 8 for i in range(8)]
    if civ == 1:
        ids = [1, 6, 4, 3, 0, 7, 5, 2]
    a, c, m, p, _, s, t, e = ids
    return [({c: 8}, {m: 3}), ({a: 12, t: 6}, {c: 4}),
            ({e: 10, s: 12}, {m: 2, a: 5}), ({c: 15, a: 12, e: 10}, {m: 0, p: 0})]


@dataclass
class Seat:
    i: int
    style: str
    ambition: str
    light: int = 250
    earned: int = 0
    hold: Counter = field(default_factory=Counter)
    cards: list = field(default_factory=list)
    routes: set = field(default_factory=set)
    allies: list = field(default_factory=list)
    introduction: dict = field(default_factory=dict)
    varied: set = field(default_factory=set)
    links: int = 0
    port: int = 0
    signed: set = field(default_factory=set)
    news: dict = field(default_factory=lambda: defaultdict(list))
    goals_seen: dict = field(default_factory=dict)
    stats: Counter = field(default_factory=Counter)

    def __post_init__(self):
        self.civ = self.i // 2
        self.name = PEOPLES[self.civ] + str(1 + self.i % 2)
        self.tests = charter(self.civ)
        self.cards.append(f"M{self.i}")
        if self.civ == 1:
            self.hold.update({6: 4, 1: 2, 5: 2, 3: 2})
        else:
            self.hold.update({(self.civ + k) % 8: n for k, n in ((1, 4), (6, 2), (5, 2), (4, 2))})

    @property
    def rank(self):
        return min(self.earned, sum(self.light >= t for t in GATES[1:]))

    def gaps(self):
        lo, hi = self.tests[min(3, self.earned)]
        need = [k for k, target in lo.items() for _ in range(target - self.hold[k])]
        extra = [k for k, count in sorted(self.hold.items()) for _ in range(count - lo.get(k, 0))]
        excess = [k for k, maximum in hi.items() for _ in range(self.hold[k] - maximum)]
        return need, extra, excess

    def provision(self, qty, capacity):
        need, _, _ = self.gaps()
        lots = need[:min(qty, capacity - self.hold.total())]
        self.hold.update(lots)
        return len(lots)

    def dock(self, other_civ, round_no, start_rank, rules, site):
        need, spare, excess = self.gaps()
        self.hold.subtract(excess)  # refuge after inspection
        while self.hold.total() + len(need) > 50:
            k = spare.pop()
            if self.hold[k] > self.tests[min(3, self.earned)][0].get(k, 0):
                self.hold[k] -= 1
        project = self.ambition == "Assembly" or self.style in ("broker", "keeper")
        job = "rest"
        if project and not self.port and len(self.allies) >= 2:
            self.port = round_no
            job = "harbour"
        elif project and self.port and self.links < min(2, len(self.allies) - 1):
            self.links += 1
            job = "link"
        elif need:
            job = f"salvage:{self.provision(2, 50)}"
        if self.port and self.links == 2:
            if rules == "early":
                self.signed.update(self.allies[:3])
            elif (other_civ in self.allies[:3] and round_no > self.port and self.stats["renewed"]
                  and (rules != "different" or self.introduction[other_civ] != site)):
                self.signed.add(other_civ)
                if self.introduction[other_civ] != site:
                    self.varied.add(other_civ)
                if rules == "witness":
                    self.signed.update(self.allies[:3])
        if self.earned < 4 and self.light >= GATES[self.earned + 1]:
            need, _, excess = self.gaps()
            if not (need or excess) and start_rank == self.earned:
                self.earned += 1
            elif need or excess:
                self.stats["cargo_wait"] += 1
        assert self.hold.total() <= 50 and min(self.hold.values()) >= 0
        return job


def barter(a, b, prepare=False):
    # Each party discloses a want list and tradable surplus. No access to hidden holds.
    want_a, offer_a, _ = a.gaps()
    want_b, offer_b, _ = b.gaps()
    if prepare:
        for p, want, offer in ((a, want_a, offer_a), (b, want_b, offer_b)):
            if p.earned >= 3:
                continue
            future, _ = p.tests[p.earned + 1]
            _, ceilings = p.tests[p.earned]
            for k, target in future.items():
                shortage = min(target, ceilings.get(k, 50)) - p.hold[k] - want.count(k)
                want.extend([k] * max(0, shortage))
            # Offer only surplus beyond both the present and next charter tests.
            offer[:] = [k for k in offer if k not in future]
    give_a = list((Counter(offer_a) & Counter(want_b)).elements())[:3]
    give_b = list((Counter(offer_b) & Counter(want_a)).elements())[:3]
    n = min(len(give_a), len(give_b))
    for p, out, inc in ((a, give_a, give_b), (b, give_b, give_a)):
        p.hold.subtract(out[:n])
        p.hold.update(inc[:n])
    return n


class Adviser:
    """Optional live calls or exact prompt-checked replay, never a remote provider."""
    def __init__(self, binary=None, archive=None):
        self.rows = []
        self.process = None
        self.trace = table(archive) if archive else []
        if binary:
            self.process = subprocess.Popen([binary], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
            status = self.process.stdout.readline().strip()
            if not status.startswith("ready "):
                raise RuntimeError(status or "adviser failed to start")
            print(status, flush=True)

    def ask(self, prompt):
        if self.process:
            print(prompt, file=self.process.stdin, flush=True)
            answer = self.process.stdout.readline().strip()
            if not answer:
                raise RuntimeError("adviser terminated")
        else:
            item = self.trace[len(self.rows)]
            assert item["prompt"] == prompt
            answer = item["answer"]
        self.rows.append(dict(prompt=prompt, answer=answer))
        if answer.startswith("error:"):
            return "none", "ignore"
        aim, response = answer.split()
        assert aim in ("accord", "verify", "compete") and response in ("consider", "ignore")
        return aim, response

    def close(self):
        if self.process:
            print("done", file=self.process.stdin, flush=True)
            assert self.process.wait(timeout=15) == 0
        else:
            assert len(self.trace) == len(self.rows)


def plan(p, opponent, foreign, nation, site, joint, pledge, traded, history, risk, gain,
         guide, allowed, adviser, roll, cautious=False):
    """No opponent object, actual order, true current or unseen private agenda is available."""
    _, coop, attack, guard, ask, heed, skill = STYLES[p.style]
    known = p.goals_seen.get(foreign, "unknown")
    advice = "off" if not allowed else "unrequested"
    reading = test = aim = "none"
    queried = allowed and roll[1] < ask
    if queried:
        reading, test = guide[site, int(joint), history, int(bool(traded))]
        # A model may abstain. Suppress unsupported conclusions even if fluent.
        if reading == "error":
            reading, test = "unclear", "clarify"  # authored fallback on refusal
        elif reading != guide_key(joint, history):
            reading = "unclear"
        advice = f"{reading}/{test}"
    use = queried and roll[2] < heed
    if adviser:
        prompt = (f"{p.name} ({p.style}); own ambition: {p.ambition}. Own Lumens {p.light}, "
                  f"people {nation}, personal routes {len(p.routes)}, partner invitations {len(p.allies)}, "
                  f"links {p.links}, ratifications {len(p.signed)}, cargo lots missing {len(p.gaps()[0])}. "
                  f"{'Crossing' if site else 'Orchard'} facing {opponent}. Their last revealed ambition: {known}. "
                  f"Ordinary loss {risk}, possible gain {gain}. Their sign: "
                  f"{'joint proposal' if joint else 'no pledge'}. Comparable promises: {HISTORY[history]}. "
                  f"Just traded: {bool(traded)}. Guide: {advice}.")
        aim, answer = adviser.ask(prompt)
        use = queried and answer == "consider"
    # The same numbers and evidence are available with the Guide off.
    belief = (.16 if joint else -.08) + (0, .13, -.21, -.04, 0)[history]
    if p.style == "reader":
        belief *= 1.6
    if cautious and history == 2 and p.style in ("keeper", "broker"):
        guard += .72
    if known == "Assembly":
        belief += .06
    if known == "All the Light":
        belief -= .05
    value = .26 if p.ambition == "Assembly" and foreign not in p.signed else 0
    if p.ambition == "Commonwealth" and len(p.routes) < 2:
        value += .16
    seek = .15 if p.ambition in ("Luminary", "All the Light") or nation >= 1100 else 0
    if gain == 0:
        seek -= .25
    if pledge and p.style != "bluffer":
        value += .15
    if p.style == "bluffer" and joint:
        seek += .16
    # Independent taste shocks are held fixed across all matched replays.
    scores = [coop + value + belief + (.11 if traded else 0) + roll[3] * .65,
              attack + seek + belief * .70 + roll[4] * .65,
              guard + seek - belief + roll[5] * .65]
    if aim != "none":
        scores[("accord", "compete", "verify").index(aim)] += .17
    before = scores.index(max(scores))
    if use:
        if reading == "promising":
            scores[0] += .19
        elif reading == "concerning":
            scores[2] += .27
        elif test == "clarify" and not joint:
            scores[2] += .06
    stance = scores.index(max(scores))
    personal = roll[6] < (.35 if stance == 0 else .84)
    lens = next((card for card in p.cards if card.startswith("L")), None)
    if p.hold.total() > 48:
        lens = None
    if use and test == "demonstrate":
        personal = False
    exposed = lens or (p.cards[0] if p.cards else "")
    return dict(stance=stance, history=history, advice=advice, use=int(use), changed=int(before != stance),
                priority=aim, distinction=int(bool(lens or personal) and roll[7] < skill),
                calibrated=bool(lens or not personal), exposed=exposed, cap=48 if lens else 50)


def orchard(a, b, die, rolls):
    x, y = a["stance"], b["stance"]
    # A offers Long. B matches unless its own calibration or a transmitted reading says otherwise.
    left, right = CURRENT[die]
    sent = left if rolls[0][8] >= .14 else 3 - left
    opposite = left != right
    pair = opposite if b["calibrated"] else sent != right
    first = ("LDB"[x], ("P" if pair else "L") if y == 0 else "LDB"[y])
    if x == y == 0:
        if pair == opposite:
            return "shared", "".join(first), (True, True)
        # A slip discloses the alignment. Both try the repair; a fallible execution is possible.
        repaired = (rolls[0][9] >= .06, rolls[1][9] >= .06)
        final = ("L" if repaired[0] else "P") + ("P" if opposite == repaired[1] else "L")
        outcome = "shared" if repaired[0] == repaired[1] else "ruin"
        return outcome, "".join(first) + "/" + final, (True, True)
    if x == y:
        result = "ruin" if x == 1 else "draw"
    else:
        result = "A" if (x - y) % 3 == 1 else "B"
    return result, "".join(first), (x == 0, y == 0)


def crossing(a, b, tide):
    counters = [0, 0]
    strain = 0
    trace = []
    kept = [True, True]
    # Both have seen the same joint proposal. A first crossing can put either side ahead.
    proposal = ((1, 1, 1), (0, 2, 1), (2, 0, 1))[tide % 3]
    for phase in range(3):
        choices = []
        for side, play in enumerate((a, b)):
            own = counters[side]
            other = counters[1 - side]
            press = 0 if side == 0 else 2
            if play["stance"] == 0:
                action = proposal[phase]
            elif play["stance"] == 1:
                action = 1 if strain and own >= other else press
            elif own < other or (phase == 2 and own < 5):
                action = press
            else:
                action = 1
            choices.append(action)
            kept[side] &= action == proposal[phase]
        x, y = choices
        trace.append("FHD"[x] + "OSX"[y])
        strain += x == 0 and y == 2
        if strain == 2:
            return "ruin", "/".join(trace), kept
        for k, gain in enumerate(CROSSING[3*x + y]):
            counters[k] = min(7, counters[k] + gain)
    result = ("draw", "A", "B", "shared")[(counters[0] == 7) + 2 * (counters[1] == 7)]
    return result, "/".join(trace), kept


def schedule(seed, rounds):
    """Fixed fixtures across comparisons, including the entry of three isolated peoples."""
    rng = random.Random(seed)
    for t in range(1, rounds + 1):
        n = 9 + sum(t >= entry for entry in (5, 9, 13))
        ring = list(range(n))
        if t > 3:
            rng.shuffle(ring)
        offset = (1, 2, -1)[t - 1] if t <= 3 else 1
        flip = [rng.randrange(2) for _ in ring]
        for j, home in enumerate(ring):
            away = ring[(j + offset) % n]
            a, b = 2 * home + flip[home], 2 * away + 1 - flip[away]
            if rng.randrange(2):
                a, b = b, a
            yield t, a, b, int(rng.random() < .3), rng.randrange(6), [
                [rng.random() for _ in range(16)] for _ in range(2)]


def season(seed, guide, mode="both", rule="renew", rounds=40, adviser=None, log=None,
           prepare=False, cautious=False):
    rng = random.Random(1000000 + seed)
    styles = list(STYLES) * 4
    rng.shuffle(styles)
    goals = list(AMBITIONS) * 3
    rng.shuffle(goals)
    seats = [Seat(i, style, goals[i // 2]) for i, style in enumerate(styles)]
    events, earned, streak = Counter(), {}, [set() for _ in PEOPLES]
    lead = {}
    deliveries = defaultdict(list)
    guide_ids = set(rng.sample(range(24), 12))
    # Keep the permission fixed for a voyage. Opposite assignments mirror the same people.
    def enabled(i):
        return mode == "both" or mode == "half" and i in guide_ids or mode == "other" and i not in guide_ids

    def group(c):
        return seats[c * 2:c * 2 + 2]

    def wealth(c):
        return sum(p.light for p in group(c))

    def qualify(p, goal):
        key = (p.civ if goal == "Commonwealth" else p.i, goal)
        if key not in earned:
            earned[key] = t
            events[goal] += 1
            now.append(f"{p.name}:{goal}")
            if goal == p.ambition and not events["first"]:
                events["first"] = t
                events["winner"] = p.name
                events["victory"] = goal

    def audit():
        assert min(p.light for p in seats) >= 0 and sum(p.light for p in seats) == 6000

    for mid, (t, i, j, site, die, rolls) in enumerate(schedule(seed, rounds), 1):
        if t not in lead:
            lead[t] = {s.i for s in seats if s.light == max(q.light for q in seats)}
            for recipient, who, topic, honoured in deliveries.pop(t, []):
                recipient.news[who, topic].append(honoured)
        a, b = seats[i], seats[j]
        pair = (a, b)
        if a.light == b.light == 0:
            events["practice"] += 1
            continue
        start = [p.light for p in pair]
        ranks = [p.rank for p in pair]
        rate = STAKES[min(*ranks, 3)]
        traded = barter(a, b, prepare)
        pledges = [r[0] < STYLES[p.style][0] for p, r in zip(pair, rolls)]
        if cautious:
            for k, p in enumerate(pair):
                reports = p.news[pair[1-k].i, site]
                if p.style in ("keeper", "broker") and reports and not any(reports):
                    pledges[k] = False
        decisions = []
        now = []
        for k, p in enumerate(pair):
            q, r = pair[1-k], rolls[k]
            reports = p.news[q.i, site]
            if reports:
                history = 1 if all(reports) else 2 if not any(reports) else 3
            else:
                history = 4 if r[10] < .15 else 0
            decisions.append(plan(p, q.name, q.civ, wealth(p.civ), site, pledges[1-k], pledges[k], traded,
                                  history, transfer(p.light, rate[0]), transfer(q.light, rate[0]),
                                  guide, t < rounds and enabled(p.i), adviser, r, cautious))
        result, trace, kept = crossing(*decisions, die) if site else orchard(*decisions, die, rolls)
        if t == rounds:
            assert all(d["advice"] == "off" and not d["use"] for d in decisions)
        events["matches"] += 1
        events[result] += 1
        events["trade"] += bool(traded)
        events["slip"] += not site and "/" in trace
        events["crossing"] += site
        amount = 0
        card = ""
        if result in ("A", "B"):
            k = int(result == "B")
            w, loser = pair[k], pair[1-k]
            amount = transfer(loser.light, rate[decisions[k]["distinction"]])
            loser.light -= amount
            w.light += amount
            audit()
            card = decisions[1-k]["exposed"]
            if card:
                loser.cards.remove(card)
                w.cards.append(card)
                events["captured"] += 1
        rewards = ["", ""]
        for k, p in enumerate(pair):
            q, d, r = pair[1-k], decisions[k], rolls[k]
            p.stats["played"] += 1
            p.stats["renewed"] = 0
            p.stats["asked"] += d["advice"] not in ("off", "unrequested")
            p.stats["used"] += d["use"]
            p.stats["changed"] += d["changed"]
            p.stats["return"] += q.civ in p.goals_seen
            p.goals_seen[q.civ] = q.ambition  # both orders are final
            p.stats["win"] += result == "AB"[k]
            p.stats["loss"] += result == "AB"[1-k]
            p.stats["shared"] += result == "shared"
            p.stats["pledges"] += pledges[k]
            if pledges[k]:
                q.news[p.i, site].append(kept[k])
                delay = 2 + int(r[11] * 3) + int(r[12] * 3)
                deliveries[t + delay].append((seats[q.i ^ 1], p.i, site, kept[k]))
                if not kept[k]:
                    p.stats["breaks"] += 1
                    p.stats["betray_win"] += result == "AB"[k]
            if result == "shared":
                p.routes.add(q.civ)
                if all(kept):
                    p.stats["renewed"] = int(q.civ in p.allies)
                    if q.civ not in p.allies:
                        p.allies.append(q.civ)
                        p.introduction[q.civ] = site
                qty = p.provision(6 if d["distinction"] else 4, d["cap"])
                if qty:
                    rewards[k] = f"lots:{qty}"
                else:
                    new_card = ("L" if r[13] < .35 else "M") + f"{mid}.{k}"
                    rewards[k] = new_card
                    p.cards.append(new_card)
                    events["found"] += 1
        # Anonymous farewell: sender chooses privately; receiver decides without the parcel.
        gifts = [0, 0]
        for k, p in enumerate(pair):
            q = pair[1-k]
            if p.light > 100 and p.style in ("keeper", "broker") and rolls[k][14] < .12:
                events["offered"] += 1
                accepts = q.hold.total() < decisions[1-k]["cap"] and rolls[1-k][15] < .75
                if accepts:
                    gifts[k] = 15
        for k, gift in enumerate(gifts):
            if gift:
                pair[k].light -= gift
                pair[1-k].light += gift
                events["gift"] += gift
                audit()
        jobs = []
        for k, p in enumerate(pair):
            q = pair[1-k]
            if p.light == 0:
                p.stats["zero"] += 1
            elif p.stats["zero"]:
                p.stats["recovered"] = 1
            jobs.append(p.dock(q.civ, t, ranks[k], rule, site))
            if p.light == 6000:
                qualify(p, "All the Light")
            if p.earned == 4:
                qualify(p, "Luminary")
            if len(p.signed) >= 3 and (rule != "varied" or len(p.varied) >= 2):
                qualify(p, "Assembly")
            group_routes = set.union(*(s.routes for s in group(p.civ)))
            if wealth(p.civ) < 1200 or len(group_routes) < 2:
                streak[p.civ].clear()
            else:
                streak[p.civ].add(q.i)
                if len(streak[p.civ]) >= 3:
                    qualify(p, "Commonwealth")
        if log is not None:
            audit()
            all_cards = [c for p in seats for c in p.cards]
            assert len(set(all_cards)) == len(all_cards) == 24 + events["found"]
            record = dict(id=mid, round=t, site="Crossing" if site else "Orchard",
                          level="Final" if t == rounds else "Standard", draw=die % 3 if site else die+1,
                          exchanged_each=traded, orders=trace, outcome=result,
                          transfer=amount, captured=card, achievements=";".join(now))
            for k, p in enumerate(pair):
                d = decisions[k]
                record.update({f"{'AB'[k]}_{key}": value for key, value in
                               dict(seal=p.name, before=start[k], rank=ranks[k]+1, promised=int(pledges[k]),
                                    history=HISTORY[d["history"]], guide=d["advice"], considered=d["use"],
                                    priority=d["priority"], stance=("cooperate", "press", "guard")[d["stance"]],
                                    target=d["distinction"], exposed=d["exposed"], prize=rewards[k],
                                    gave=gifts[k], after=p.light, dock=jobs[k], active=p.rank+1,
                                    nation=wealth(p.civ), partners=len(p.allies), signatures=len(p.signed)).items()})
            log.append(record)
    top = max(s.light for s in seats)
    end = {p.i for p in seats if p.light == top}
    events["early_leader"] = int(bool(lead[11] & end))
    events["top"] = top
    events["zero_now"] = sum(p.light == 0 for p in seats)
    events["zero_ever"] = sum(p.stats["zero"] > 0 for p in seats)
    events["included_gain"] = sum(p.light - 250 for p in seats if enabled(p.i))
    friendly = [p for p in seats if p.style in ("keeper", "broker")]
    events["friendly_zero"] = sum(p.light == 0 for p in friendly)
    events["friendly_light"] = sum(p.light for p in friendly)
    for key in ("asked", "used", "changed", "return", "breaks", "betray_win", "pledges", "recovered", "cargo_wait"):
        events[key] = sum(p.stats[key] for p in seats)
    audit()
    return seats, events


def summary(seats):
    return [dict(seal=p.name, style=p.style, ambition=p.ambition, light=p.light, highest=p.earned+1,
                 active=p.rank+1, cards=len(p.cards), lots=p.hold.total(), routes=len(p.routes),
                 partners=len(p.allies), links=p.links, port=p.port, signatures=len(p.signed),
                 **{k: p.stats[k] for k in ("played", "shared", "win", "loss", "pledges", "breaks", "betray_win",
                                           "zero", "recovered", "cargo_wait", "asked", "used", "changed")})
            for p in seats]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--seed", type=int, default=261226)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--adviser", type=Path)
    source.add_argument("--replay", type=Path)
    source.add_argument("--batch", type=int, help="matched scripted worlds per rule")
    source.add_argument("--followup", type=int, help="extra paired consent and trade tests")
    source.add_argument("--holdout", type=int, help="second seed set: consent breadth and self-protection")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    guide = read_guide(HERE / "Guide.csv")
    if args.batch or args.followup or args.holdout:
        columns = ("matches practice A B shared ruin draw crossing slip trade captured found gift "
                   "first winner victory Assembly Commonwealth Luminary top early_leader zero_now zero_ever "
                   "recovered cargo_wait asked used changed return breaks betray_win pledges included_gain").split()
        rows = []
        choices = [("off", "renew"), ("half", "renew"), ("other", "renew"),
                   ("both", "renew"), ("both", "early"), ("both", "witness")]
        if args.followup:
            choices = [("both", "different"), ("both", "renew"), ("both", "different")]
        if args.holdout:
            choices = [("both", "renew"), ("both", "varied")] * 2
        start = 1000 if args.holdout else 0
        for seed in range(start, start + (args.batch or args.followup or args.holdout)):
            for n, (mode, rule) in enumerate(choices):
                prepare = bool(args.holdout or args.followup and n > 0)
                cautious = bool(args.holdout and n >= 2)
                _, e = season(seed, guide, mode=mode, rule=rule, prepare=prepare, cautious=cautious)
                row = dict(seed=seed, guide=mode, consent=rule,
                           **{key: e[key] for key in columns}, total_control=e["All the Light"])
                if args.followup:
                    row["anticipate"] = int(prepare)
                if args.holdout:
                    row.update(cautious=int(cautious), friendly_zero=e["friendly_zero"],
                               friendly_light=e["friendly_light"])
                rows.append(row)
        name = "Holdout.csv" if args.holdout else "Followup.csv" if args.followup else "Worlds.csv"
        save(args.out / name, rows)
        return
    adviser = Adviser(args.adviser, args.replay) if args.adviser or args.replay else None
    log = []
    try:
        seats, events = season(args.seed, guide, adviser=adviser, log=log)
    finally:
        if adviser:
            adviser.close()
    if adviser:
        save(args.out / "Advice.csv", adviser.rows)
    save(args.out / "Season.csv", log)
    save(args.out / "Travellers.csv", summary(seats))
    print(dict(events))


if __name__ == "__main__":
    main()
