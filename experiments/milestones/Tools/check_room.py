"""Exercise a disposable Long Play room over WebSockets (requires websockets 15)."""

import argparse
from contextlib import ExitStack
import json
import re
import time

from websockets.sync.client import connect


def send(client, **request):
    client.send(json.dumps(request))


def receive(client, kind):
    update = json.loads(client.recv(timeout=12))
    if kind not in update:
        raise RuntimeError(f"Expected {kind}, got {next(iter(update))}")
    return update[kind]


def check_room(url, count):
    names = ["Aster", "Birch", "Cedar", "Dahlia"][:count]
    settings = {"mode": "Long Play", "collectionID": "mix:cinema+synth"}
    clients = []

    def state(*, counting_down=False):
        updates = [receive(client, "state") for client in clients]
        assert all(item == updates[0] for item in updates)
        assert not updates[0]["disconnected"]
        delay = updates[0].get("handoffMilliseconds")
        if counting_down:
            assert 0 < delay <= 5000
        else:
            assert delay is None
        return updates[0]["board"]

    def play(seat, turn, **action):
        send(clients[seat], play={"turn": turn, "action": action})
        board = state(counting_down="place" in action and turn + 1 < count)
        assert board["turnID"] == turn
        return board

    with ExitStack() as stack:
        for index, name in enumerate(names):
            client = stack.enter_context(connect(url, open_timeout=12, close_timeout=3))
            clients.append(client)
            if index == 0:
                send(client, createLobby={"name": name, "settings": settings})
            else:
                send(client, joinLobby={"name": name, "code": code.upper().replace(" ", " - ")})
            seat = receive(client, "seat")
            if index == 0:
                code = seat["code"]
                assert re.fullmatch(r"[a-z]{3,5}( [a-z]{3,5}){2}", code) and len(set(code.split())) == 3
            assert seat["index"] == index and seat["code"] == code
            for member in clients:
                lobby = receive(member, "lobby")["room"]
                assert lobby["names"] == names[:index + 1] and lobby["settings"] == settings

        send(clients[0], start={"roster": names})
        board = state()
        assert board["settings"] == settings and board["turnID"] == 0
        for turn, active in enumerate(clients):
            assert len(board["openingTitles"]) == 3 and not board["observerGuesses"]
            board = play(turn, turn, choose={"index": 0})
            assert set(board["clue"]) == {"id", "title"} and "answer" not in board
            send(active, play={"turn": turn, "action": {"preview": {"gap": 1}}})
            observers = [index for index in range(count) if index != turn]
            for index in observers:
                assert receive(clients[index], "preview") == {"turn": turn, "gap": 1}
            guesses = {}
            for index in observers:
                guesses[str(index)] = len(guesses) // 2
                board = play(index, turn, guess={"gap": guesses[str(index)]})
                assert board["observerGuesses"] == guesses and board["gap"] == 1
                assert "answer" not in board
            if turn == 0:
                for index in range(count):
                    board = play(index, turn, endVote={"agree": True})
                    assert set(board["endVotes"]) == set(range(index + 1))
            placed = time.monotonic()
            board = play(turn, turn, place={"gap": 1})
            assert board["observerGuesses"] == guesses and board["reveal"]["chosen"] == 1
            assert "year" in board["answer"] and len(board["endVotes"]) == count
            if turn + 1 < count:
                board = state()
                assert time.monotonic() - placed >= 4.9
                assert board["turnID"] == turn + 1 and "reveal" not in board
        assert [player["attempts"] for player in board["players"]] == [1] * count
        print(f"Passed: {count} seats, word code, mixed packs, previews, Guess Along, timed handoff and equal turns.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="ws://127.0.0.1:8787/play")
    parser.add_argument("--players", type=int, choices=(2, 3, 4), default=2)
    args = parser.parse_args()
    check_room(args.url, args.players)
