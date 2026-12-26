# Indoor air · Airthings Wave Plus

Unlock [Home Hub on the Mac](http://localhost:8765/#house) or open `/#house`
on the private Tailscale dashboard. Choose **Indoor air** or a reading,
search the Orb for **Radon**, or open **Conditions → Indoor air · Wave Plus**
with the house selected. Both dashboards read the same history. Only the
Mac needs Bluetooth access to the monitor.

Select a measurement and choose **1 hour**, **2 hours**, **24 hours** or **7 days**.
Tap or drag across the chart to select the nearest saved reading. Use
the slider or its arrow keys to step through individual samples. The cards
always show the last successful read. **Refresh** reloads the Mac's saved
history. The time is when the Mac read the monitor, shown in Central time.

- The [Wave Plus](https://www.airthings.com/manuals/wave-plus) reports
  carbon dioxide (CO₂), total volatile organic compounds (VOCs), temperature,
  relative humidity and atmospheric pressure about every five minutes.
  It cannot measure **carbon monoxide (CO)** or particulates. Use a
  dedicated CO alarm.
- The monitor supplies both the rolling 24-hour and long-term radon
  averages. These update hourly. One pCi/L equals 37 Bq/m³. The graph
  window changes which readings are shown, leaving the monitor's averaging
  periods intact. New sensors require time to calibrate.
- A dash means a measurement was unavailable. Failed checks and readings
  older than ten minutes are marked as previous data. The graph leaves
  gaps for missed checks. A phone using the monitor, Bluetooth range,
  sleep and a disabled radio can all affect collection.

## Compare hours

Select **Compare hours** on Home Hub or search for it in the Orb. The two
columns compare typical values in consecutive hours. At 9:52, for example,
the comparison covers 7:50–8:50 and 8:50–9:50. The five-minute interval
starting at 9:50 can still change. Its reading belongs on the current card
but stays out of both medians and the two-hour chart. The dividing line
marks the hour boundary. Other chart periods end at the time of the check.

- **How much changed?** The difference is the second median minus the first.
  Half the samples lie on each side of the median. A short burst can move
  the maximum without moving the median much. Check the high, low, time and
  adjacent samples on the chart before interpreting a spike. Humidity
  differences are percentage points. Values round for display.
- **How much evidence?** Each measurement needs its own current value and
  at least 10 of 12 completed slots in each hour, with no two adjacent
  missing slots across the pair. This is a display rule. A failed read or
  stale monitor also pauses the comparison. Gaps in the trace mark missing
  values, skipped slots or more than eight minutes between reads. The gap
  count covers intervals between available readings only.
- **Which measurement?** Home starts with CO₂ and falls back to humidity,
  temperature or VOCs when necessary. In the full view, choose any of those
  or pressure. The two radon averages already have their own time windows.
  Successive Bluetooth reads of the same average add no independent evidence.

One monitor represents the air near that device. A regional observation
can put an indoor temperature in context. These measurements cannot identify
a pollutant source, establish how many people are home or show what caused
a change. No presence data enters the calculation. Home's latest request
returns one saved sample plus the counts and eligible medians. The full
chart still uses only the existing seven days of local history.

## Set up on the Mac

With the owner's approval, use a Wave Plus in Bluetooth mode. Leave an
existing SmartLink hub configuration intact. The Mac needs Swift, the
macOS SDK and the workspace's Node version. From the repository root:

```sh
node workspace/airthings/setup.mjs install
node workspace/airthings/setup.mjs connect
node workspace/airthings/setup.mjs verify
```

Allow Bluetooth for **Inner Sanctum Air**. Compare the number in the Mac
dialog with the Airthings app or the label under the backplate before
choosing **Connect**. The reader checks Airthings manufacturer data, model
2930 and the [measurement characteristic](https://github.com/Airthings/waveplus-reader).
It saves a digest of the confirmed serial and the Mac's peripheral ID
after a valid read. This identifies the selected device on this Mac;
Bluetooth advertisements do not authenticate a sender. Setup refuses
to overwrite a binding. No Airthings account is needed.

An approved [dashboard restart](../README.md#persistent-access-on-the-host-mac)
starts one sampler. It runs every five minutes while the Mac is awake and
the dashboard service runs, including while the browser is locked. A
temporary connection failure gets one retry after 15 seconds. The reader
fetches current values and disconnects. It sends no configuration changes. The
browser cannot initiate a Bluetooth scan or choose a device.

The private `~/Library/Application Support/Inner Sanctum Airthings/`
directory contains the locally signed reader, `device.json` and
`history.sqlite`. The database keeps one successful read per five-minute
interval. The sampler prunes entries older than seven days at each check
and the dashboard filters them out on every view. Keep the directory
owner-only and outside synced storage.

## Removal and tests

With approval, lock the dashboard, then use
`node workspace/airthings/setup.mjs remove` to delete the reader, binding
and history. If a read is in progress, wait until it finishes. Revoke
**Inner Sanctum Air** in **System Settings → Privacy & Security → Bluetooth**.
An approved dashboard restart removes the launcher.

These tests use disposable fixtures and never contact the monitor:

```sh
node --test workspace/airthings.test.mjs
node --test --test-name-pattern='Home (Wave Plus|Hub)|the locked server|HTTPS hostname' workspace/workspace.test.mjs
```

Set `CHROMIUM` for the [workspace browser tests](../README.md#verify).
