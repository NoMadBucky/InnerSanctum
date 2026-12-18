# Family Nest public story

<https://familynest.lounge.fyi/> introduces the iPhone app. Scroll, use
the arrow keys or choose **Play story**. Sound is opt-in. The
[announcement](https://familynest.lounge.fyi/#family-nest) links directly
to the reunion. Reduced motion shows still seasons, and the HTML story
is readable without JavaScript.

## First publication

On 2026-12-18 the development Mac served [the static site](../site/)
through the dedicated `familynest-lounge` Cloudflare Tunnel. The proxied
`familynest` CNAME in `lounge.fyi` pointed to
`4fbea9e5-e752-4f4a-93f8-a8b4ae1aceca.cfargotunnel.com`. The connector
had four edge connections. Both containers restart with Docker unless
explicitly stopped. The Mac must be awake, online and running Docker Desktop.

The first release was built from the working tree based on `18d06b2`.
The local `familynest-site-site` image ID was
`sha256:e25d3f4ff4a7e5b6273e4acf94a487d0377bc75dc60abc1c5cf3b114556396cf`.
The SHA-256 of the sorted public file checksums was
`7ef386ea5bb67e2f1132db8749632a81206ef6901342eae8bd71d46332b9c504`.
To compute the same digest from this directory:

```sh
(cd ../site && find . -type f | sed 's|^\./||' | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256)
```

Public HTTPS returned 200 with trusted TLS. The browser verified the
root and all 45 files against the release. Thirteen private or unrelated
paths returned 404. Chromium and WebKit with an iPhone viewport played
the story and music. The reunion kept moving, and reduced motion held a
still frame. These are dated observations.

## Seasons release

On 2026-12-18 the `familynest-site` project replaced just the static site
container behind `familynest-lounge`. Nine stops cover two turns of the
seasons from spring to spring. The children carry flowering twigs from the
first nest into two new ones. Three generations gather on the original
branch before the iPhone announcement.

The [full poem](https://familynest.lounge.fyi/poem.html) and four excerpts
use Anne Bradstreet's public-domain *In reference to her Children* (23 June
1659), [*Several Poems*, 1678, pp. 245–248](https://digital.library.upenn.edu/women/bradstreet/1678/1678.html#children).
The reading page is served with the story and links back to the reunion.

The release was built from the working tree based on `18d06b2`. The image
ID was `sha256:27debd4df14a57d3e50cd491051897593196905c2f6adc8e425004c8765e2642`.
The digest using the command above was
`509d5fe8bdf475d155d040323a73e7cc53a68ee1c93b9ecf0cc1499b19d8b15d`.
The first image was tagged `familynest-site-site:previous` before the update.
Loopback and trusted public HTTPS served the expected root and all 59
files byte for byte. Each of the four audio range requests returned the
requested 400 bytes with HTTP 206. Thirteen private or unrelated paths
returned 404 on both origins.

Desktop Chromium and iPhone-sized WebKit completed the public story in
53.4 seconds. Both passed checks for the changing mix, replay, scrolling
in both directions, continuing motion at the reunion, poem navigation,
reduced motion and the no-script fallback. WebKit also kept its place
on rotation.

## Preview and artwork

Serve only `site/` for local development. From this directory:

```sh
python3 -m http.server 4897 --bind 127.0.0.1 --directory ../site
```

Open <http://127.0.0.1:4897/>. There is no application build or sign-in.
[Story controls](../site/story.js) drive the [canvas scene](../site/theatre.js)
using one viewport of scroll per season and a separate clock for flights,
feeding, songs and weather. Art, music and fonts are local. Fraunces and
DM Sans ship with their [OFL licenses](../site/assets/fonts/).

The WebP layers and `stage.json` come from [the Blender model](../story-art/model.py).
[Morning Song](../story-art/score.py) is an original 16-bar loop at 72 BPM.
On sound opt-in, Web Audio starts the four parts in sync. Scrolling mixes
in the fledglings, partners and grandchildren without restarting the music.
Regeneration is optional and overwrites the corresponding
assets. Use Python 3.11 with `bpy==4.5.9`, `numpy<2`, Pillow and SciPy,
plus `ffmpeg` with `libmp3lame` for the score:

```sh
python ../story-art/model.py
python ../story-art/score.py
```

Use `model.py --draft --out PATH` for disposable low-resolution proofs.
The favicon comes from the Parent Birds app icon. The social image
`cover.jpg` uses the opening scene and the announcement title.

## Approved operations

Agree on target, action, checks and rollback before each live operation.
Run these commands from `experiments/family-nest/publishing/`. Its
[Compose project](compose.yaml) is `familynest-site`. The parent directory
has a different Compose project containing the private family lab.
The web image copies a snapshot of public files. Checkout edits take
effect only after rebuilding and recreating the site container.

```sh
docker compose --profile public ps
cloudflared tunnel info familynest-lounge
cloudflared tunnel --config cloudflared.yml ingress validate
cloudflared tunnel --config cloudflared.yml ingress rule https://familynest.lounge.fyi/
```

The hostname must match `http://site:8080`; other hosts must hit the
404 fallback. Only the connector mounts the tunnel's owner-readable UUID
JSON file from `~/.cloudflared/`. Set `CONNECTOR_UID` to the file owner's
UID if it differs from 501. Keep the zone certificate outside both
containers. Reuse the established DNS record and tunnel.

To release an approved update, tag the running image for rollback first:

```sh
docker image tag "$(docker inspect -f '{{.Image}}' "$(docker compose ps -q site)")" familynest-site-site:previous
docker compose --profile public up -d --build --wait
```

### Verify

Compare the loopback and HTTPS root with the intended release. Require
HTTP 200 for the page and assets, 206 for audio byte ranges and 404 for
private paths. Use a browser or curl; the edge rejected the default
Python `urllib` user agent with Cloudflare error 1010 at first publication.

```sh
curl -fsS http://127.0.0.1:8791/ | cmp - ../site/index.html
curl -fsS https://familynest.lounge.fyi/ | cmp - ../site/index.html
curl -fsS -r 0-399 -o /dev/null -w '%{http_code}\n' https://familynest.lounge.fyi/assets/morning-song.mp3
curl -sS -o /dev/null -w '%{http_code}\n' https://familynest.lounge.fyi/lab/roster.mjs
curl -sS -o /dev/null -w '%{http_code}\n' https://familynest.lounge.fyi/FamilyNest/PhoneSecrets.swift
```

On desktop and phone, check scrolling in both directions, story playback
through all nine stops, optional music layers, rotation and replay. Confirm
motion continues at the announcement and stops with reduced motion enabled.
Follow the link to the complete poem and return to the reunion.

### Rollback

For an update, restore the saved image and repeat verification against
the previous release:

```sh
docker image tag familynest-site-site:previous familynest-site-site:latest
docker compose --profile public up -d --no-build --wait site
```

For a failed first publication, remove only the new `familynest` CNAME
after confirming it still targets the UUID above. Run
`docker compose --profile public down` here. Confirm no connectors remain,
then delete the unused tunnel with
`cloudflared tunnel delete 4fbea9e5-e752-4f4a-93f8-a8b4ae1aceca`.
Verify the DNS record is absent and loopback port 8791 has closed. Record
the outcome in the [project registry](../../../project-registry.md).
