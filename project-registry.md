# Project registry

This is InnerSanctum's read-only routing registry. Accept an alias or the exact
host and path in the URL column, with or without `https://` or the final slash.
Match the whole path: `matterkeep.com` means `landing`, not every MatterKeep
workspace. `cove` and `gallery` are separate applications. For `milestones`,
the hostname identifies the project; the only game endpoint is the exact
WebSocket URL in its row. Neither `lounge.fyi` nor `lounge.fyi/milestones`
is a match.

Checkout paths are relative to the InnerSanctum repository root and describe
the local layout reviewed on 2026-11-24 (Milestones added 2026-12-17,
Family Nest added 2026-12-18).
A source branch is not a deployed revision. Use the owner repository's root
and component `AGENTS.md` where present before separately authorized source work.

## Routing

| Alias | URL | Checkout · component · source branch | Operating guidance |
| --- | --- | --- | --- |
| `landing` | <https://matterkeep.com/> | `../MatterKeep` · `Guide/public-site/` · `main` | `Guide/public-site/DEPLOYMENT.md`, Current state |
| `barry` | <https://matterkeep.com/barry/> | `../MatterKeep` · `Personal/` · `main` | [InnerSanctum cutover](create-cutover.md) for writer authority; [archived Notes Save rollout](archive/notes-save-rollout.md) for successor service acceptance |
| `litigation` | <https://matterkeep.com/litigation/> | `../MatterKeep-Litigation` · `Demo/` and `website/` · `feature/litigation-workspace` | `Demo/docker/README.md`, Current observed owner-review state; `Demo/progress.md` |
| `bho` | <https://matterkeep.com/bho/> | `../BHO` · `website/` · `main` | `website/README.md` and root `AGENTS.md` for the live desk; [archived Notes Save rollout](archive/notes-save-rollout.md) for Notes Source acceptance and recorded publisher holds |
| `cove` | <https://matterkeep.com/bloniencove/> | `../MatterKeepCove` · repository root · `main` | `docs/deployment.md`; confirm current reader binding before relying on it |
| `design` | <https://design.matterkeep.com/> | `../MatterKeep` · `Guide/design-site/` · `main` | `Guide/design-site/README.md` for component operations and release state |
| `gallery` | <https://bloniencove.com/> | `../BlonienCove` · repository root · `main` | `README.md` and `main.py` identify the gallery; no current operator runbook found |
| `milestones` | <https://milestones.lounge.fyi/> · `wss://milestones.lounge.fyi/play` | `.` · `experiments/milestones/` · `main` | [Game server and Cloudflare route](experiments/milestones/Design/Hosting.md) |
| `family-nest` | <https://familynest.lounge.fyi/> · <https://familynest.lounge.fyi/join> · <https://familynest.lounge.fyi/blonien> | `.` · `experiments/family-nest/` · `main` | [Story, waitlist and Cloudflare route](experiments/family-nest/publishing/README.md) · [Private trip operations](experiments/family-nest/publishing/README.md#private-trip-route) · [Nest Preview sign-in and calendar](experiments/family-nest/identity/README.md) |

## Last recorded status

These are dated observations or documentation records, not current health
checks. External evidence paths below are locators, not instructions to open
those files or contact the services during a hub lookup.

| Alias | Evidence date | Recorded status and source |
| --- | --- | --- |
| `landing` | 2026-11-06 | `Guide/public-site/DEPLOYMENT.md` records the completed launcher path cutover for `system/com.matterkeep.public`; HTTPS apex and chooser returned 200. |
| `barry` | 2026-11-24 | The [Notes Save rollout](archive/notes-save-rollout.md) records the Personal Notes-only successor and a verified signed-in Save. InnerSanctum remains the only writer of Personal `OKF/`; the former writer was not restored. |
| `litigation` | 2026-11-03 | `Demo/progress.md` records a healthy demo container, anonymous HTTPS sign-in, and closed enrollment. Signed-in acceptance was not established by that check. A second linked worktree, `../MatterKeep-Litigation-open-enrollment` (`feature/demo-open-enrollment`), exists; confirm the exact worktree and reviewed revision before planning a release. |
| `bho` | 2026-11-24 | The [Notes Save rollout](archive/notes-save-rollout.md#bho-notes-source-activation) records a verified BHO Notes Source Save through InnerSanctum. The owner hold remained on and other publishers and Work writing stayed held. Use an isolated worktree for source changes that could trigger the live reloader. |
| `cove` | 2026-10-23 | `../BHO/website/ACCEPTANCE.md` records an operator-reported tunnel mapping, not current service or reader acceptance. `docs/deployment.md` describes the independent read-only workspace. |
| `design` | 2026-11-09 | `Guide/design-site/README.md` and `Guide/design-site/docs/signing-c3b-2026-11-09.md` record the running invite-only signing candidate and scoped wallet acceptance. This does not establish deployment of newer editor source. |
| `gallery` | 2026-10-23 | `../BHO/website/ACCEPTANCE.md` records an operator-reported tunnel route and tailnet reachability on port 4304. This is not a fresh HTTPS check or authenticated gallery acceptance; supervisor and rollback procedure are unconfirmed. |
| `milestones` | 2026-12-17 | [Build 12 playtest deployment](experiments/milestones/Design/Hosting.md#playtest-deployment) (`4a3588a`) used the dedicated `milestones-lounge` tunnel to `127.0.0.1:8787` on the development Mac. Two guests verified three-word invitations, Guess Along and automatic handoff over `wss://milestones.lounge.fyi/play` with trusted TLS. The HTTPS root returned 404. Both jobs are session-only. |
| `family-nest` | 2026-12-21 | The [days2 release](experiments/family-nest/publishing/README.md#shared-planning-and-travel-days) passed HTTPS and administrator checks for member editing, trip chat, passes and two plan clocks at `/blonien`. The [3D map, weather, games, check-in requests, location sharing, album and offline viewer](experiments/family-nest/README.md#local-trip-preview) remain local. Review [release boundaries](experiments/family-nest/publishing/README.md#approval-boundaries) before building from this checkout. Hosting depends on the development Mac with its user logged in, Docker and `familynest-lounge`. [Nest Preview 0.2 (6)](experiments/family-nest/identity/README.md#private-iphone-preview) was waiting for TestFlight review on 2026-12-18; review status was not rechecked. |

## Operating boundary

The hub reports and plans; it does not fetch live URLs, open private stores,
edit sibling checkouts, or run operator commands. A later live operation needs
separate approval for the exact target and action, with verification and
rollback agreed in advance. Keep authentication and write authority with the
owning application. The registry does not change the Personal cutover or grant
access to any service.
