# Inner Sanctum local workspace

The workspace is a single-owner, read-only page at
<http://localhost:8765/>. The app binds only to `127.0.0.1`. The optional
Tailscale Serve configuration below adds a private HTTPS address. Each
address has its own WebAuthn relying party and passkey.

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
The alias can appear in browser history. A bookmark still requires an unlock.
Images load as you browse. Selecting a video or guide loads it on demand.
Close the preview with **Close** or Escape.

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
Close the page or choose **Lock** to discard the view. Reloading or
15 minutes of inactivity also locks it.

To stop the server, press Control-C in the terminal running it. A restart uses
the same registered passkey. There is no automatic startup or network setup.
If the server stops while a page is unlocked, lock or close that page too.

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
- A verified passkey assertion returns one snapshot and a random preview
  token. The tab holds the token in memory and sends it only in same-origin
  POST bodies. No session cookies or persistent browser storage are used.
  Active tabs periodically renew access. **Lock** discards the view, revokes
  the media URLs and requests revocation on the Mac. Unrenewed tokens expire
  after 15 minutes. Restarting clears every token. The Mac account still
  controls access to files on disk.
- The snapshot includes `project-registry.md`, `README.md`, `docs/roadmap.md`,
  and `docs/operator-guide.md`. Dates describe recorded observations. The
  app makes no live checks and does not index `OKF/` or `SourceFiles/`.
  Fonts and browser scripts are served locally.
- [The preview list](previews.mjs) names the only additional files the
  server may read. They come from `experiments/barrys-bijou/`,
  `experiments/lounge/` and the optional sibling checkout `../MuskyTheory/`.
  A missing checkout affects only its previews. The server accepts fixed
  identifiers, rejects linked files and serves guides as plain text.
  Neither registry paths nor links in guides grant access to other files.

## Verify

Run `npm --prefix workspace test`. To include the WebAuthn browser tests, set
`CHROMIUM` to a local Chromium executable if Playwright's default Chromium
is absent. Tests use virtual authenticators, ephemeral loopback ports,
and disposable state directories. They never enroll a key on the user's page.
