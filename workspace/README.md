# Inner Sanctum local workspace

The workspace is a single-owner dashboard at <http://localhost:8765/>.
The project library is read-only. After unlocking, the owner can manage
research areas, set a Synology shortcut and chat with a local model. The app
binds only to `127.0.0.1`. Tailscale Serve can add a private HTTPS address.
Each address has its own WebAuthn relying party and passkey.

## Browse the library

Choose a project to see its purpose, source location, guide paths and dated
registry update. A site opens in a new tab only when you follow its link.
Milestones has a game endpoint only. Bijou opens with a native app overview
and a link to its opening reel. **Library** brings you back to your search.

The **Assets** tab searches the selected files by name, project or path.
Each of these project pages also has its own gallery:

- **Musky Theory** (`/#project=musky-theory`): first outing poster and tour,
  field log artwork, Lure Atlas, iPhone screen and pilot brief.
- **Bijou** (`/#project=bijou`): iPhone and Mac icons, opening reel, marquee,
  monogram and movie journal guide.
- **Subkey** (`/#project=subkey`): five radio illustrations and the first
  meeting section of the shared lounge guide.

Append the fragment to either workspace address to bookmark a project.
The alias can appear in browser history. A bookmark still requires sign-in.
Images load as you browse. Selecting a video or guide loads it on demand.
Close the preview with **Close** or Escape.

## Explore project connections

Choose **Connections** beside **Library** or bookmark `/#connections`.
Search by project, component, resource or path. Try **Docker**, open
**Read registry evidence**, then follow **Family Nest**. Its project page
shows the requirements for hosting the site separately from the trip API
and iPhone app. Follow **Mac session** to compare those requirements with
the Milestones playtest.

- **Operations** distinguishes explicit hosting requirements from recorded
  use. The dates refer to observations in the [registry](../project-registry.md).
  Inner Sanctum makes no live availability checks.
- **Shared locations** groups exact hosts and checkouts. Each project keeps
  its own routes and folders. Sharing a location implies no dependency.
- **Components** lists the parts of each project. Choose one to open its
  project page. Library search also includes component and resource names.

**View registry** opens the same snapshot used for these connections.
Individual resources and shared locations have bookmarkable links, such as
`/#connection=docker`. The browser can retain identifiers in history.
Following a bookmark still requires an unlocked workspace.

### How the catalog works

The design borrows Backstage's [system model](https://backstage.io/docs/features/software-catalog/system-model/)
and [two-way relations](https://backstage.io/docs/features/software-catalog/well-known-relations/).
The existing Node app builds both views from the same records at sign-in.
There is no Backstage installation, separate catalog database or discovery job.

[Connections](connections.mjs) defines components within each registry alias.
An operating link requires a matching component, evidence date and quoted
registry sentences. If any change, the link drops out of the next snapshot
until reviewed. To maintain the list, check the registry entry, update its
mapping and run the workspace tests. Shared locations come directly from
the routing table. Adding a connection grants no new access to files or services.

## Interests and private shortcuts

Use **Add area** to save a topic, an optional question or note, and links to
registered projects. The first four active areas appear on the Projects view.
**Areas** searches all topics, including paused ones. Edit, pause, resume or
remove an area there. Removing an area leaves the projects and originals intact.
The list starts empty. No topics are inferred.

Under **Synology NAS**, choose **Set up** and enter the private HTTPS address
for DSM or File Station. Examples include `https://diskstation.local:5001/`
and `https://nas.example.ts.net:5001/`. Use a trusted address reachable from
the device opening the link. Keep credentials, query strings and fragments
out of the shortcut. The browser opens it in a new tab on request. Synology
handles authentication. The workspace does no discovery, proxying, mounting,
sync or file indexing on the NAS.

For a NAS that runs Tailscale directly, the owner can separately approve
one HTTP shortcut. Verify the peer in the Mac's Tailscale device list and
confirm the exact IPv4 address and DSM port with the owner. Only a local
call to `updatePreferences` can supply the `confirmedHTTP` option. The
saved root URL is the approval; web requests cannot grant it or change the
HTTP destination. Replacing or removing the shortcut clears the exception.

Connect Tailscale on the device opening the shortcut first. Tailscale
encrypts the connection between peers. HTTP provides no browser-level TLS
verification. Prefer HTTPS when DSM has a trusted certificate.

**Home Hub** is a placeholder until a hub exists. A single-owner iPhone app
is a future idea. For now, open the private HTTPS address on an iPhone with
Tailscale connected. Safari's **Add to Home Screen** keeps the address handy.

## Chat with Unsloth on the Mac

1. In Unsloth Studio on the Mac, load a local chat model. Open **Settings →
   API**, create a dedicated **inference-only** key and copy it once.
2. Unlock the workspace and choose **Chat** (or bookmark `/#chat`). Paste
   the key in **Unsloth API key** and choose **Save to Keychain**. The Mac
   checks the key against Studio's model list before saving it. Key
   permissions are set in Studio. **Change key** replaces the saved value.
   Revoke old keys in Studio.
3. Send a message. Desktop Enter sends and Shift-Enter inserts a line break.
   **Stop** cancels a reply. **New chat**, **Lock** and reload clear the
   conversation from the tab. Use **Check connection** after starting Studio
   or changing the loaded model.

The server calls only `http://127.0.0.1:8989/v1/models` and
`http://127.0.0.1:8989/v1/chat/completions`. It rejects redirects, checks for
a loaded local chat model and leaves model selection to Studio. It sends
plain text from the current conversation, with tools and MCP disabled.
There is no cloud fallback or automatic access to files, notes or projects.
Studio's own listener, logging and model settings remain under its control.
The library works when Studio is offline.

Inner Sanctum stores no transcript on disk. The browser sends up to ten recent
complete exchanges and the current prompt, within a 48,000-byte JSON limit.
Each prompt may contain up to 4,096 characters. Replies stream as plain text,
with a 1,024-token limit and a three-minute timeout. Only one reply can run
at once across the two addresses.

## Start on the Mac

Use Node.js 22.13 or newer. From the repository root:

```sh
npm --prefix workspace ci --ignore-scripts
npm --prefix workspace start
```

Leave that process running. On the first start, open the private setup file
in a browser on the same Mac. In a second Terminal window:

```sh
open -a Safari "$HOME/Library/Application Support/Inner Sanctum/Setup.html"
```

Select **Create passkey**, approve the browser prompt, then select
**Unlock with passkey**. For later visits, open <http://localhost:8765/>.

To stop a manually started server, press Control-C in its terminal. A restart
uses the same registered passkey. The npm command installs no startup agent.
If the server stops while a page is unlocked, lock or close that page too.

## Stay signed in on a personal browser

Select **Keep me signed in on this browser** before unlocking with a passkey.
That browser profile can reopen the same address after refreshes, browser
quits and Mac restarts, with no fixed expiry. Anyone using the profile can
open the library. Leave the box unchecked on shared devices. Ordinary tabs
lock on reload, close or 15 minutes of inactivity.

- **Lock** forgets this browser at this address. The Tailscale address and
  localhost have independent browser keys as well as independent passkeys.
- **Lock all browsers** at the bottom of the page revokes remembered sign-ins
  and open sessions on both running listeners. Passkeys stay registered.
  Connected tabs check for revocation every 30 seconds and when brought to
  the foreground. A disconnected device can still display previously loaded
  content until it reconnects or closes the page.
- Clearing site data, browser eviction or a private browsing session ending
  can remove the saved key. Sign in with the passkey again to restore access.
  The library snapshot and chat history are discarded on every reload.

## Persistent access on the host Mac

The owner-approved installation uses the user LaunchAgent
`local.innersanctum.workspace` in `~/Library/LaunchAgents/`. It starts the
dual-listener command below from this checkout at login and restarts it on
exit. Tailscale Serve runs in background mode (`--bg`) on HTTPS port 8765.
The Mac must be awake, the user logged in and Tailscale connected. No
terminal needs to stay open. Do not start a second copy on those ports.

Inspect with `launchctl print "gui/$(id -u)/local.innersanctum.workspace"`
and `tailscale serve status --json`. A restart invalidates temporary grants
and regenerates any pending enrollment file. Startup, route, update and rollback
operations require approval for the specific change. Keep other Serve routes
intact and Funnel off.

## Optional Tailscale session

Use only with approval for the specific machine, route, checks, and rollback.
Confirm the host's full MagicDNS name, HTTPS availability, and that port
8765 is unused in `tailscale serve status --json`. Record existing routes
before the change. The following example uses a placeholder hostname.

1. Stop the local-only process. Start the workspace with the approved
   MagicDNS hostname. The local page stays on 8765. A separate loopback
   listener on 18765 accepts only the configured Tailscale host and port.

   ```sh
   node workspace/server.mjs --tailscale machine.example.ts.net
   ```

2. In another terminal, start the foreground HTTPS proxy. Keep it running
   for this session. Existing Serve routes must remain intact.

   ```sh
   tailscale serve --https=8765 http://127.0.0.1:18765
   ```

3. Verify that `https://machine.example.ts.net:8765/` presents a trusted
   certificate and a locked page. Confirm that `/Setup.html` and
   `/project-registry.md` return 404, the existing Serve configuration is
   unchanged, and Funnel is off. On the host Mac, `http://matterkeep:8765/`
   redirects to that HTTPS address if `matterkeep` resolves to `127.0.0.1`.
   Other devices should bookmark the full HTTPS address.
4. For first use, open the private setup file on the host Mac. Replace the
   example name with the same full hostname. Use a passkey provider
   available to the devices you intend to use.

   ```sh
   open -a Safari "$HOME/Library/Application Support/Inner Sanctum/machine.example.ts.net/Setup.html"
   ```

5. To roll back or end the session, stop this foreground Serve command
   with Control-C first. Verify its port was removed and the earlier routes
   remain. Stop the dual-listener app, restart `npm --prefix workspace start`
   and check the localhost page. Keep both credential records. Never reset
   the whole Serve configuration.

## Access and data

- The owner-only directory `~/Library/Application Support/Inner Sanctum/`
  contains the public credential record in `owner.sqlite`. The authenticator
  manages the private key. Its sync settings depend on the passkey provider.
- Before enrollment, keep `Setup.html` private. It carries a one-time
  enrollment secret in a URL fragment. The page clears the fragment, and the
  server invalidates it on restart or successful registration. Each hostname
  accepts one credential. There is no web reset or password fallback.
- Remembering a browser requires a fresh passkey assertion. The browser
  stores a non-exportable Web Crypto signing key in this origin's IndexedDB.
  The server keeps the public key and browser ID in `owner.sqlite`, bound
  to the owner and exact origin. Resuming requires a signature over a fresh,
  single-use challenge valid for one minute.
- A successful sign-in returns one snapshot and a random access token.
  The tab holds the token in memory and sends it only in same-origin POST
  bodies. There are no session cookies. Active tabs and remembered browsers
  periodically renew access. **Lock** discards the view, revokes
  the media URLs and requests revocation on the Mac. Unrenewed tokens expire
  after 15 minutes. Restarting clears every token. The Mac account still
  controls access to files on disk.
- Both addresses share the owner's areas and shortcut in `preferences.json`
  (mode `0600` in the private workspace directory). Updates check the last
  seen revision and replace the file atomically. If another tab has saved
  changes, reload to refresh. Settings stay outside the repository,
  Personal OKF and BHO. The optional Studio key is a separate macOS Keychain
  item, service `local.innersanctum.workspace.unsloth`, account `studio`.
  The server never sends the saved key to clients.
- The snapshot includes `project-registry.md`, `README.md`, `docs/roadmap.md`,
  and `docs/operator-guide.md`. Dates describe recorded observations. The
  app makes no live project checks and does not index `OKF/` or `SourceFiles/`.
  Fonts and browser scripts are served locally.
- [The preview list](previews.mjs) names the additional project files the
  server may read. They come from `experiments/barrys-bijou/`,
  `experiments/lounge/` and the optional sibling checkout `../MuskyTheory/`.
  A missing checkout affects only its previews. The server accepts fixed
  identifiers, rejects linked files and serves guides as plain text.
  Neither registry paths nor links in guides grant access to other files.

## Verify

Run `npm --prefix workspace test`. To include the WebAuthn browser tests, set
`CHROMIUM` to a local Chromium executable if Playwright's default Chromium
is absent. Tests use virtual authenticators, ephemeral loopback ports,
disposable state directories, a simulated Keychain and simulated Studio
responses. They never enroll a key on the user's page.
