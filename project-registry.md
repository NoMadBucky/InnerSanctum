# Project registry

This is InnerSanctum's read-only routing registry. Accept an alias or the exact
host and path in the URL column, with or without `https://` or the final slash.
Match the whole path: `matterkeep.com` means `landing`, not every MatterKeep
workspace. `gallery` identifies the standalone Blonien Cove site. For `milestones`,
the former hostname and exact WebSocket URL identify the project even though
the playtest is offline. Neither `lounge.fyi` nor `lounge.fyi/milestones`
is a match. Musky Theory uses `musky-theory`. Bijou is a native app;
use `bijou` by alias only. Subkey has its own site at `subkey.party`.

Checkout paths are relative to the InnerSanctum repository root and describe
the local layout reviewed on 2026-11-24 (Milestones added 2026-12-17,
Family Nest added 2026-12-18, Musky Theory, Bijou and Subkey added 2026-12-22,
and the standalone gallery checkout reviewed 2026-12-22).
A source branch is not a deployed revision. Use the owner repository's root
and component `AGENTS.md` where present before separately authorized source work.

## Routing

| Alias | URL | Checkout · component · source branch | Operating guidance |
| --- | --- | --- | --- |
| `landing` | <https://matterkeep.com/> | `../MatterKeep` · `Guide/public-site/` · `main` | `Guide/public-site/DEPLOYMENT.md`, Current state |
| `barry` | <https://matterkeep.com/barry/> | `../MatterKeep` · `Personal/` · `main` | [InnerSanctum cutover](create-cutover.md) for writer authority; [archived Notes Save rollout](archive/notes-save-rollout.md) for successor service acceptance; `Personal/Cove/README.md` for the reader archive |
| `litigation` | <https://matterkeep.com/litigation/> | `../MatterKeep-Litigation` · `Demo/` and `website/` · `feature/litigation-workspace` | `Demo/docker/README.md`, Current observed owner-review state; `Demo/progress.md` |
| `bho` | <https://matterkeep.com/bho/> | `../BHO` · `website/` · `main` | `website/README.md` and root `AGENTS.md` for the live desk; [archived Notes Save rollout](archive/notes-save-rollout.md) for Notes Source acceptance and recorded publisher holds |
| `design` | <https://design.matterkeep.com/> | `../MatterKeep` · `Guide/design-site/` · `main` | `Guide/design-site/README.md` for component operations and release state |
| `gallery` | <https://bloniencove.com/> | `../BlonienCove-passkeys` · repository root · `feature/invite-passkeys` | `README.md` for access, photography and release notes; `views.py` and `main.py` define the reviewed files |
| `milestones` | Retired: <https://milestones.lounge.fyi/> · `wss://milestones.lounge.fyi/play` | `.` · `experiments/milestones/` · `main` | [Game server and playtest retirement](experiments/milestones/Design/Hosting.md#playtest-retirement) |
| `family-nest` | <https://familynest.lounge.fyi/> · <https://familynest.lounge.fyi/join> · <https://familynest.lounge.fyi/blonien> | `.` · `experiments/family-nest/` · `main` | [Story, waitlist and Cloudflare route](experiments/family-nest/publishing/README.md) · [Private planner and native APIs](experiments/family-nest/publishing/README.md#private-trip-route) · [Identity and calendar](experiments/family-nest/identity/README.md) |
| `musky-theory` | <https://muskytheory.com/> | `../MuskyTheory` · website at repository root and `iPhone/` · `main` | `README.md`, Publish through Cloudflare Tunnel; `docs/pilot.md` and `docs/m1-tracker.md` for the app |
| `bijou` | Native app | `.` · `experiments/barrys-bijou/` · `main` | [Movie journal](experiments/barrys-bijou/README.md) · [Build and pairing guide](experiments/barrys-bijou/run.md) |
| `subkey` | <https://subkey.party/> | `.` · `experiments/lounge/party/` and shared `experiments/lounge/` · `main` | [Browser beta](experiments/lounge/README.md#subkey) · [Worker and release checks](experiments/lounge/party/README.md#release-checks) |

## Last recorded status

These are dated observations or documentation records, not current health
checks. External evidence paths below are locators, not instructions to open
those files or contact the services during a hub lookup.

| Alias | Evidence date | Recorded status and source |
| --- | --- | --- |
| `landing` | 2026-12-22 | `Guide/public-site/DEPLOYMENT.md` records the chooser update on `system/com.matterkeep.public`; HTTPS apex and chooser returned 200. BHO and Litigation still resolved. Both former reader names returned “Workspace not found”. |
| `barry` | 2026-11-24 | The [Notes Save rollout](archive/notes-save-rollout.md) records the Personal Notes-only successor and a verified signed-in Save. InnerSanctum remains the only writer of Personal `OKF/`; the former writer was not restored. |
| `litigation` | 2026-11-03 | `Demo/progress.md` records a healthy demo container, anonymous HTTPS sign-in, and closed enrollment. Signed-in acceptance was not established by that check. A second linked worktree, `../MatterKeep-Litigation-open-enrollment` (`feature/demo-open-enrollment`), exists; confirm the exact worktree and reviewed revision before planning a release. |
| `bho` | 2026-11-24 | The [Notes Save rollout](archive/notes-save-rollout.md#bho-notes-source-activation) records a verified BHO Notes Source Save through InnerSanctum. The owner hold remained on and other publishers and Work writing stayed held. Use an isolated worktree for source changes that could trigger the live reloader. |
| `design` | 2026-11-09 | `Guide/design-site/README.md` and `Guide/design-site/docs/signing-c3b-2026-11-09.md` record the running invite-only signing candidate and scoped wallet acceptance. This does not establish deployment of newer editor source. |
| `gallery` | 2026-12-22 | An anonymous HTTPS browser reached `/Login`. The supervised gallery listened on loopback port 4304. `main.py`, `views.py` and `guide.py` matched the installed release. The standalone site was unchanged; signed-in access was not tested. |
| `milestones` | 2026-12-22 | [Playtest retired](experiments/milestones/Design/Hosting.md#playtest-retirement). The server and connector stopped on the Mac Studio. The `milestones-lounge` tunnel and its DNS record were deleted. Both authoritative nameservers returned NXDOMAIN for `milestones.lounge.fyi`. The [Build 12 playtest](experiments/milestones/Design/Hosting.md#playtest-deployment) (`4a3588a`) ran in a Mac session on 2026-12-17. |
| `family-nest` | 2026-12-23 | The [travel1 website release](experiments/family-nest/publishing/README.md#travel-day-release) updated overnight connections, offline PDFs and sharing at `/blonien`. Loopback, public HTTPS and signed-out checks passed. Signed-in tests used a disposable service. The [December 21 service and native APIs](experiments/family-nest/publishing/README.md#surf-map-and-family-sharing) stayed in place. Hosting requires the logged-in development Mac, Docker and `familynest-lounge`. [iPhone trip screens](experiments/family-nest/README.md#iphone-design-preview) remain local; TestFlight distribution is on hold. The [0.2 (6) calendar pilot](experiments/family-nest/identity/README.md#private-iphone-preview) was waiting for review on 2026-12-18; status was not rechecked. |
| `musky-theory` | 2026-12-17 | `../MuskyTheory/docs/m1-tracker.md` records an offline guest outing and sign-off through AC-07. The iPhone pilot was still in internal testing. The website uses a separately published snapshot, as described in `../MuskyTheory/README.md`. |
| `bijou` | 2026-12-14 | The [iPhone and Mac movie journal](experiments/barrys-bijou/README.md) gained poster refresh, an updated opening reel, more quiz questions and rewatch dates in source revision `0fe8e72`. Distribution was not verified. |
| `subkey` | 2026-12-20 | The [Subkey release record](experiments/lounge/party/README.md#winter-cabin-lights-and-musky-playback) reports a winter cabin update and a playback fix on the invite-only site. Sign-in, private-path and sign-out checks passed at release. |

## Test services stopped on 2026-12-22

* `milestones`: After the [playtest shutdown](experiments/milestones/Design/Hosting.md#playtest-retirement),
  port 8787 was closed and Cloudflare reported zero connectors. The owner
  retired the dedicated route. The other three tunnels remained healthy.
  Cloudflare Workers is an option for a future relaunch.
* `musky-theory`: The accounts staging agent stopped and port 18081 closed.
  Its LaunchAgent remains installed and can start at the next login. The
  shared tunnel stayed up and `https://muskytheory.com/` returned HTTP 200.

## Retired reader

On 2026-12-22, `matterkeep.com/bloniencove` and its descendants returned
HTTP 410 without forwarding. The former `cove` alias and URL are retired.
For preserved artwork and reference code use `barry` → `Personal/Cove/`.
The original `../MatterKeepCove` checkout remains historical. The public
site's `Guide/public-site/DEPLOYMENT.md` records the retirement checks.

## Operating boundary

The hub reports and plans; it does not fetch live URLs, open private stores,
edit sibling checkouts, or run operator commands. A later live operation needs
separate approval for the exact target and action, with verification and
rollback agreed in advance. Keep authentication and write authority with the
owning application. The registry does not change the Personal cutover or grant
access to any service.
