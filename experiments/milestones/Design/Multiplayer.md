# Milestones multiplayer plan

Design, 17 December 2026. [Online Competitive](../README.md#play-online)
supports two to four guests. Solo play remains available offline without an account.
For multiplayer, everyone uses their own display and connects to the same
game over the internet, even in the same room. Skip pass-and-play, local
network discovery and peer hosting.

## Competitive rooms

The host chooses the game length and built-in collection, then shares three
random, distinct [short words](../Server/GameCode.swift). Codes ignore case
and accept whitespace or hyphens. The server reserves the code for one room
and resolves the collection ID against its built-in library,
including combinations of packs. A guest cannot supply a file path, upload
an answer deck or open a personal pack. [Hosting](Hosting.md) covers the
game endpoint and Cloudflare route.

The lobby shows the settings and turn order. Only the host can start,
with two to four connected players and the roster they saw. A departure
before the start frees that seat. Remaining players keep their own
reconnect keys even if their seat numbers change. Once play starts the
roster is fixed. A disconnected player has two minutes to return. Losing
a guest in the lobby releases that seat; losing the host or a player in
the game closes the room after the grace period.

Each player gets a separate hand, three opening choices and one scored
guess on their first turn. Combined packs resolve year collisions before
the deal. Standard samples 11 distinct years per player across the whole
room. Long Play splits the distinct years evenly, leaving out the remainder.
The trophy shows live card counts, attempts and timelines. In Long Play
anyone can vote to finish the current rotation. Votes may be withdrawn
until unanimous; partial votes expire at the next rotation. A unanimous
vote locks the last rotation, even during a reveal. There is no online
miss limit. Tied leaders share first place pending Head-to-Head.

### Rules and visibility

The [engine checks](../Tests/main.swift) exercise [Match](../Milestones/Match.swift)
with fixed deals for two, three and four seats. The rules are independent
of SwiftUI, networking and login. For example, in two-player Standard:

1. A chooses one of three undated titles. Their timeline has one card and
   they still have ten guesses. B sees A's timeline and first clue.
2. A moves from before to after the opening card. B sees the highlighted
   gap change and uses **Guess Along** to pick *before*. A sees B's name and
   guess immediately. Neither sees the answer. B cannot confirm A's placement.
3. A confirms correctly. Both see the date and the same two-card timeline.
   B's guess shows a miss without costing a turn. Retrying the confirmation
   costs no extra turn. A late preview or guess is ignored.
4. B gets their own opening choice, then misses. Both see the correct gap.
   A has two cards, B has one, each has nine guesses left and A is up.

Each player has a separate [Round](../Milestones/Round.swift) on the server.
`Round.place(at:)` grades a gap. `Match` owns the rotation, public board
and finish rules. Keep **format** (Competitive, Cooperative, Head-to-Head)
separate from **length** (`GameMode`: Standard or Long Play).

### Online playtests

Run that example through the [game server](../Server/main.swift) over a WebSocket
with an iPhone and an iPad. The server deals, checks the seat and turn,
grades once, reveals and advances. The host invites players. The server
holds the game for two minutes if either device disconnects.

- **Preview:** send changes to the selected gap, including drag hover,
  tagged with the turn. Each [rail](../Milestones/TimelineRail.swift)
  positions the marker for its own screen. Discard obsolete previews.
- **Guess Along:** an observer can share one unscored gap per clue before
  placement. Use the same taps, drag, scroll and arrows as a scored guess.
  Show the active player's gap with a gold eye and a year interval, even
  when the gap is offscreen. Keep the observer's selection local until they
  confirm, then follow the active player again. The server records the gap
  by seat, restores it on reconnect and clears it at handoff. Compare guesses
  on the original timeline, even if the active player added a card. Group
  names by gap and show how many observers agree. Never wait for a guess.
- **Confirm:** send the actual tapped gap with the turn ID. Each turn can
  accept only one choice, one placement and one handoff, even after a retry.
  A double-tap can target a different gap from the last preview. In online
  play, [GameView](../Milestones/MilestonesApp.swift) animates the server's
  result instead of grading locally or writing a solo high score.
- **Handoff:** after a hit or miss, the server gives everyone five seconds
  to inspect the reveal, then advances the turn. A vote during the countdown
  preserves its deadline unless it ends the game. A disconnect pauses play;
  when everyone reconnects, show the reveal for five seconds again. The
  final reveal stays on screen until each player chooses **See Results**.
- **Hide the answer:** send only a random per-game card ID and clue before
  reveal. A full `Event` includes the answer; even the
  [CSV importer](../Milestones/CollectionDeck.swift) uses `csv:<year>` IDs.
  Keep dates, notes, sources and future draws out of previews and reconnects.
- **Recover:** disconnect just after confirming, then resume the same seat
  with a private reconnect token. Both displays must agree on the latest
  turn, scores and reveal without replaying the move. A room code alone
  cannot reclaim someone else's seat.

During the other player's turn, send a reaction, then use **Table Talk**
to type or dictate a reply. Check that only the reviewed text is sent,
only recipients with playback enabled hear it, mute stops playback, and
denying permissions still allows typing. Test the microphone on devices.

Repeat through ten complete rotations. Check that each player made exactly
ten guesses, both see the same standings and the expired code and reconnect
tokens cannot open the game again. Use the [solo checks](../README.md#playtest)
to catch regressions in opening choices, grading and Long Play.

## Game rules

| Format | Opening and draws | Play and result |
| --- | --- | --- |
| Competitive | Each player chooses one of three on their first turn. Deal different clues from the pack. | Watch the active player build their own timeline. Most cards wins. |
| Cooperative | Start one shared timeline. Take turns drawing from one deck. | Build the longest timeline together. Show team results and each player's successful placements and attempts. |
| Head-to-Head | Give everyone the identical starting card and draw sequence. | Build individual timelines. Most cards wins. Two or more can play. |

An opening card is free. A correct placement adds a card; a miss shows the
correct gap without adding it. In rotating games, only the active player
can place. Everyone follows that player's selection live.

- **Standard:** ten scored guesses per player. Four players make 40 guesses;
  a perfect shared timeline with one opener has 41 cards.
- **Long Play:** no miss limit. When the group agrees to **End After This
  Round**, finish the rotation so everyone gets equally many guesses.
  Check that there are enough unused cards before starting another rotation.
  For Standard, check capacity before starting the game. Combined packs
  need the full distinct-year pool; the solo Standard mix stops at 11.
- **Cooperative voting:** the host can turn suggestions off. Otherwise,
  observers vote for a gap on their own screens. Show the votes on the
  active player's timeline; that player makes the final call and earns
  credit for a successful placement.
- **Head-to-Head:** have everyone lock in independently before revealing
  any placements or the date. Watching an earlier player's reveal would
  give away the answer. Timelines can diverge as people miss.
- **Ties:** tied leaders play a Head-to-Head battle. Proposed sudden death:
  start with the same fresh mini-timeline, reveal together and keep only
  correct players if anyone was correct. If all miss, draw again. Repeat
  until one remains.

Before adding Cooperative and Head-to-Head, decide how to choose the shared
opener, when placement votes appear and what happens if a tiebreak runs
out of cards.

## Invitations and private groups

**Guest play** lasts one game. Anyone with its invitation code or link can
join the open lobby using a temporary nickname. Let the host close admission
and fix the roster at the start. End guest access with the game. Never give
guests group membership, archives, direct messages or the source pack.

**Private groups** can each have administrators, members, their own custom
collections, standings, messages and notification settings. Invite one
member, several or the whole group to an impromptu live game. A Head-to-Head
invitation can grow to more players before play starts.

**Scheduled challenges** let members play the deck of the day, week or a
custom interval on their own time. For example, Wisconsin Wednesday could
run from 6 a.m. to 9 p.m. Central. Freeze the pack version, starting card
and draw order at opening. Give each member one resumable attempt. Count
only finishes by the server deadline, then publish standings to the group.
Offer tied leaders a separate timed challenge so they can settle the tie
without being online together.

### Group privacy

- Check membership for every group read, write, invitation and notification.
  Scope names, avatars, player IDs, caches and results to the group. No
  public activity feed or cross-group membership directory.
- Personal packs stay on device until the owner chooses an audience.
  Distinguish playing cards in a room from sharing a reusable collection.
  Ask explicitly before including guests or sharing into another group.
- Keep direct messages accessible only to their participants. Discard live
  previews after use. Save group history only by choice. On removal, revoke
  group access and clear cached group data.
- **Isolation check:** join two groups on one device. A member of just one
  must be unable to fetch the other's deck, results or messages, even with
  a copied link. Leave one group and check that only the other still works.

## Atmosphere and account decisions

Evaluate one invite-only [ATProto Space](https://atproto.com/guides/spaces)
per group for membership, shared packs and opt-in results. The
[sync model](https://atproto.com/guides/space-sync) suits durable records.
Keep live previews, hidden answers, turn order and deadlines on the game
server. A game seat can belong to a guest or a returning player.

[Spaces](https://atproto.com/specs/space) control access but do not provide
end-to-end encryption. Readers can see records across the Space. A direct
author's stable identifier (DID) can link their activity across groups
despite different nicknames. Test that exposure before choosing who writes
records. Keep private guesses and one-to-one messages out of group records.

Investigate sign-in alongside the first playtest. Compare hosting Milestones
accounts on our own ATProto Personal Data Server with first-party passkeys,
connecting existing Atmosphere accounts, and offering Sign in with Apple
as an equivalent option. For external accounts use [OAuth](https://atproto.com/guides/auth)
with [minimal permissions](https://atproto.com/guides/permission-requests)
and identify the account by DID rather than its changeable handle.

Apple's [login rule](https://developer.apple.com/app-store/review/guidelines/#login-services)
requires an equivalent privacy-preserving option for third-party primary
login unless an exception applies. It does not specifically mandate Sign in
with Apple. Ask [App Review](https://developer.apple.com/distribute/app-review/)
whether an Atmosphere-only client qualifies before relying on an exception.
Guest play alone does not settle that question.

Provide separate controls to leave a group, disconnect Atmosphere and
[delete a Milestones account and its data](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
Keep social credentials on the device and allow in-app revocation under
[Apple's account rules](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage).
Use temporary seats for guests; even automatically created guest accounts
would need a deletion option.

## Conversation at the table

Start with quick reactions. For conversation, let players type or dictate,
review the text and confirm the audience: game room, private group or
individual member. Guests can interact only in their room, subject to host
controls. Use [on-device recognition](https://developer.apple.com/documentation/speech/sfspeechrecognitionrequest/requiresondevicerecognition)
where supported, with a visible microphone indicator and typing as fallback.
Send text only. Skip open microphones and video.

Recipients can opt into [spoken playback](https://developer.apple.com/documentation/avfaudio/avspeechsynthesizer),
choose voice and speed, announce senders, disable direct messages or mute
people. Include blocking, content filtering, reporting, timely review and
support contact information with [user-generated content](https://developer.apple.com/app-store/review/guidelines/#user-generated-content).

## Build order

1. Implemented: two-guest Standard, live selection, Guess Along, reveal, handoff, reconnect and
   temporary Table Talk with reactions, dictation and optional speech.
2. Implemented: two to four Competitive seats, invitation lobby, group guesses,
   shared pack selection, live standings, equal rotations and Long Play.
3. Cooperative timeline, optional voting and individual contributions.
4. Head-to-Head locks, simultaneous reveals and competitive tiebreaks.
5. Returning identities, private groups, custom decks and live invitations.
6. Scheduled challenges, resumable attempts, standings and notifications.
7. Extend Table Talk to private groups and direct messages with audience controls.
