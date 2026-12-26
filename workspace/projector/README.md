# Home projector and Homatics

Unlock [Inner Sanctum on the Mac](http://localhost:8765/) or the
[private Tailscale dashboard](../README.md#optional-tailscale-session). Choose
**Home Hub → Home → Projector remote** or **Homatics remote**. The Orb also
finds **Projector**, **Homatics**, **Plex** and **Netflix**. Each remote appears on
both dashboards when the server starts with its own pairing and the Python
environment installed. A remembered browser at either address can operate
both remotes. Pairing credentials stay on the Mac.

## Homatics Dongle Q

**Refresh** checks the current app, power, volume and available Cast
session. Native Android apps can play without sharing a Cast title or
timeline. The **Netflix** shortcut asks before opening the installed app
with its fixed `netflix://` link. Netflix may resume playback.
[Android TV Remote limitations](https://www.home-assistant.io/integrations/androidtv_remote/#limitations-and-known-issues)
include failed package launches and Netflix ignoring commands. Use the
physical remote for Netflix playback if needed. Volume and power can also
affect the TV over HDMI-CEC. Use the projector remote for HDMI inputs,
picture settings, Ethernet wake and local SimLake movies.

Choose **Homatics Wi-Fi** in [Home Hub](http://localhost:8765/#house)
or **Traffic** in this remote to sample the dongle's Wi-Fi counters. Allow about
90 seconds for two readings. Each direction shows the last interval,
**Active** for a positive byte change or **Idle** for zero, the average
bit rate, bytes transferred and the cumulative gateway count. The eight
most recent intervals stay in the open panel. Leaving **Traffic**, hiding
the page, locking or choosing **Stop sampling** clears them.

The gateway counts all apps and local transfers. It cannot assign traffic
to Netflix or show individual bursts within an interval. Totals can reset
after reconnecting. A reset, changed client, ambiguous address or gap over
90 seconds requires a new baseline. The dashboard rechecks the receiver's
Bonjour address and never substitutes a shared Ethernet port or household
internet total. The separate Mac counter covers only control connections.

## Plex and HDHomeRun

On either dashboard, choose **Plex** or **HDHomeRun** on the remote.
The projector groups these shortcuts under **Open an app**. Confirm the
screen before changing apps. Android TV needs the corresponding package
(`com.plexapp.android` or `com.silicondust.view`) and app-link support.
Opening HDHomeRun may use a tuner. A reported app in front establishes
neither playback nor a successful channel change.

**Home Hub → Home → Plex & DVR** also offers **Movie Night**. The Mac
checks the paired device's power state, sends a single Wake key if
asleep and waits up to four seconds for power before opening Plex. Unknown
power or an unreachable Android service stops the sequence. There is no
power toggle or Wake-on-LAN fallback. Check the screen before retrying.
The [lighting automation](../home-assistant.md#movie-night-lighting)
requires separate setup on the Green.

In the [tuner panel](../home-assistant.md#hdhomerun-flex-duo), check
the selected screen and open Live TV first. A station shortcut requires
a unique number with the same station name in the current lineup and
at least one idle tuner with both states known. A change in either
screen's pairing requires a dashboard restart before using that screen.
The Mac checks power and the foreground app before each key. Even a
brief reported change between keys stops the sequence. Loss of focus
can leave a partial number; use the physical
remote to clear it. **Channels and keypad** also has individual digits,
a decimal point and Enter. Manual keys act on the focused app without
checking a lineup. Avoid typing in an unexpected field.

For an approved hardware trial, start at a known screen with the physical
remote available. Cancel one prompt, then try one launch on that device.
Verify the active app and profile. With spare tuner capacity, check a
whole number and a subchannel from the actual lineup. Stop if input,
power or focus changes unexpectedly. Restore the previous station,
app, input and power state manually. Check the second screen separately.
Retain the prior dashboard release and existing pairings for rollback.

## Using the remote

Opening the dialog reads status. **Refresh** checks again. Closing, hiding
the tab or locking clears the dialog. Commands go once to the selected
device. If a result is uncertain, check the screen before trying again.
Keep the physical remote nearby, especially for power and input changes.

- **Remote:** use the arrows, OK, menu, volume, playback and channel keys.
  **Settings** opens the projector's menus. Choose an installed app by shortcut
  or Android package ID. Focus a search field on the projector before
  sending text. Avoid passwords. Android key support varies by manufacturer,
  input, app and power state. HDMI, brightness, 3D and sleep keys can be
  ignored. Wake requires an active network listener or optional Ethernet wake.
- **Cast:** view the receiver and media session. The receiver can report
  track, artist, playback state and timing. Some apps and HDMI sources omit
  metadata. Stream controls depend on the session. Seeking resumes playback.
  **Loop winter holiday** and **Loop drone lake tour** play the saved
  [SimLake movies](#simlake-video).
  Other media links must be direct public HTTPS URLs with a matching type. The
  receiver fetches the URL. Starting a new session can interrupt an existing
  one. Keep sign-in links, private media and credentials out of this field.
- **Usage:** Mac TCP totals cover the remote, Cast and metadata sockets
  sampled during successful requests in this dialog. They include connection
  setup. A separate counter shows the video bytes sent by this Mac during
  an active SimLake loop, including [background playback](#background-playback).
  Neither reading includes other apps'
  streaming traffic. **Read gateway
  counters** appears with the [gateway reader](../README.md#explore-project-connections).
  The internet and Ethernet totals overlap. Rates need two readings.
  Counters can restart, and several devices can share one Ethernet port.
- **Privacy:** Cast reports its statistics, cloud IPC and secure pairing
  flags. These are read-only observations from local Cast setup metadata.
  The Android TV Remote pairing is separate. These flags do not establish
  the contents or destinations of network traffic, the presence or absence
  of spyware, or Android's own diagnostics preferences. Use the on-screen
  settings to check permissions, updates, unknown installs and
  [Play Protect](https://support.google.com/androidtv/answer/12188351).

### SimLake video

Choose a loop under **Cast** and confirm to replace the current session,
including Spotify. Keep the Mac awake. The receiver repeats a one-item
queue. The sender stays connected after the dialog closes. Use **Refresh**
to read the playback position, repeat mode and transfer count. **Stop** or
**End Cast session** ends playback. A long pause, a network interruption
or a restart of the process serving the movie can end the loop.

Both movies are silent 1080p30 renders from the common SimLake v22 viewer.
They exclude the viewer controls and private supplements. Keep the files
owner-only in `~/Movies/Private/`, outside the checkout.

| File | Running time | Local data per copy |
| --- | --- | --- |
| `SimLake - Winter Holiday.mp4` | 2:00 · Snowfall, snowmobile trail and a decorated cabin at dusk | 219 MB |
| `SimLake - Drone Lake Tour.mp4` | 2:48 · Summer flight over the lakes | 374 MB |

The [movie sender](../projector-tour.mjs) verifies the selected file digest
before playback. A replacement requires review. Each loop starts a temporary
HTTP listener on the Mac's LAN address. It accepts the paired projector's IP
and one random path for the selected movie.
It serves no dashboard routes or folders. The movie travels unencrypted
on the home network. Use on a trusted LAN. The listener closes when the
sender ends or after four minutes without video transfers. Transfer totals
stay in memory. A temporary Unix socket in the private pairing directory
lets the status reader check bytes served for the current movie, including
repeats and buffering. Counts exclude protocol headers.

### Background playback

On the paired Mac, run one of these commands from the repository root:

```sh
node workspace/projector/loop.mjs status
node workspace/projector/loop.mjs winter
node workspace/projector/loop.mjs summer
node workspace/projector/loop.mjs stop
```

The [script](loop.mjs) runs a start command under `nohup`, independently
of the terminal and dashboard. It accepts a recognized idle Home screen or
an existing SimLake loop on this Mac. It leaves other apps, inputs and
movies alone. Choosing the same loop again reports its status. Use `stop`
to end the current SimLake loop or `summer` to switch back to the lake tour.

The sender uses `caffeinate -i` to prevent idle system sleep only while it
runs. It releases the assertion when playback ends and never relaunches
after Stop, a change of source or a reboot. A status check returns the
current position in seconds and, when available, video bytes sent since
the loop started. Thirty complete winter copies use about 6.56 GB of
local network traffic per hour.

### A device traffic sample

The gateway supplies per-client Wi-Fi readings and shared Ethernet counters.
For an existing, authorized capture that includes the projector, run the
command shown under **Usage** from the repository root. It uses the existing
[offline Wireshark reader](../gatus/README.md#packet-diagnostics). For example:

```sh
node workspace/wireshark-summary.mjs capture.pcapng --device 192.0.2.10 > "$HOME/device.json"
```

Substitute the address from the signed-in view and save outside the checkout.
Choose the resulting file in **Open device summary**. The file stays in this
tab. It includes only the address, sample duration, packet count and
directional frame bytes. Check the address was assigned to the projector at
capture time. A Mac on a switched network normally sees only part of the
traffic. Missing packets and IPv6 flows are outside this IPv4 sample.

## Pair once on the Mac

Use the Android TV Remote and Cast Bonjour records for the same device. Resolve both
hostnames to the same private IPv4 address. Use the UUID from the Cast
receiver's `.local` hostname. From the repository root:

```sh
uv sync --locked --project workspace/projector
workspace/projector/.venv/bin/python -Es workspace/projector/device.py pair "$IP" "$CAST_UUID"
workspace/projector/.venv/bin/python -Es workspace/projector/device.py verify
```

For Homatics, use its **own** IP and Cast UUID and the following commands
after the same `uv sync`. The setup helper also checks the receiver's model,
manufacturer and Cast UUID before requesting a code.

```sh
workspace/projector/.venv/bin/python -Es workspace/projector/device.py --homatics pair "$IP" "$CAST_UUID"
workspace/projector/.venv/bin/python -Es workspace/projector/device.py --homatics verify
```

Enter the selected device's six characters in the Mac dialog. The helper checks a
fresh authenticated connection. It refuses to replace existing credentials.
The separate owner-only `~/Library/Application Support/Inner Sanctum Projector/`
and `~/Library/Application Support/Inner Sanctum Homatics/` directories
each contain `client.pem`, `key.pem` and `device.json`, all mode
`0600`. Keep both directories private and outside synced storage. The server
checks the Android TV certificate against the pairing and checks the Cast
hostname against the configured address. A changed address or identity
requires review. Cast uses local self-signed TLS; its metadata is self-reported.

For optional Wake-on-LAN, use `configure-wake` in place of `verify` and
enter only the projector's verified Ethernet MAC. A blank entry disables it.
The button sends a single unicast magic packet. Delivery depends on the Mac's
neighbor cache, network and projector standby support. A sent packet gives
no assurance of power-on.

To disconnect, use `forget` in place of `verify` to remove the three local
files. Keep `--homatics` for the dongle; omitting it selects the projector.
Revoke the remote on the selected device if supported. Lock any open
tabs. The server reads the files afresh for every request. An approved
[dashboard restart](../README.md#persistent-access-on-the-host-mac) updates
button visibility after setup or removal. Never change the network route
to enable this feature.

## Verification

From the repository root, with disposable fixtures:

```sh
uv run --locked --project workspace/projector python -m unittest discover -s workspace/projector
node --test workspace/projector.test.mjs workspace/network-devices.test.mjs workspace/wireshark-summary.test.mjs
node --test --test-name-pattern='Home (projector|Homatics|Hub)|Living room|Plex|the locked server|HTTPS hostname' workspace/workspace.test.mjs
```

Set `CHROMIUM` for the [workspace browser tests](../README.md#verify).
The fixtures use a virtual authenticator, simulated devices and a short
loopback file. Test disruptive actions separately with the owner at the
projector.
