# Nest thermostat and Google Home

Unlock either dashboard and choose **Home Hub → Home**. Each panel appears
after the workspace Mac has its own confirmed device binding. Opening a panel
reads status. Selecting a device or changing a field does not start an
automation. **Refresh** reads changes made in the Google Home app.

## Nest thermostat

The panel displays the thermostat's temperature, humidity, HVAC state and
reported targets. When enabled, it can set the heat or cooling target,
select an available mode or Eco setting, and start or stop a supported fan
timer. It uses Google's [Smart Device Management API][thermostat], so the
thermostat and the Mac both need internet access. Scheduling and Eco
temperature preferences remain in Google Home.

1. Confirm the model and the Google account associated with it. Google's
   Device Access program excludes the first- and second-generation Nest
   Learning Thermostat. [Registration][registration] uses a consumer Google
   account and has a one-time $5 fee if it was not already paid.
2. Follow Google's [Device Access setup][setup] for a Google Cloud project
   with Smart Device Management enabled and a Web application OAuth client.
   Add `http://127.0.0.1:18769/nest/callback` as an authorized redirect URI
   for that client. Associate its ID with a Device Access project.
3. On the workspace Mac run:

   ```sh
   node workspace/nest/setup.mjs connect
   ```

   Enter the Device Access project ID, then the OAuth client ID. Enter the
   secret into the Mac's private prompt. Authorize only the intended
   thermostat in Google's browser screen. The setup checks that exactly
   one thermostat was authorized and asks you to confirm it before saving.
   OAuth credentials stay in the user's Mac login Keychain. The setup
   callback listens only on Mac loopback and closes after authorization.
4. Start the updated dashboard and compare its reading and targets with
   Google Home. The private `nest.json` file in
   `~/Library/Application Support/Inner Sanctum/` starts with
   `"control": false`. Set it to `true` after approving controls and restart
   the dashboard. Both unlocked dashboard addresses can then send commands.

For the first live control check, record the current target, change it by
one degree without changing the mode, compare it with the thermostat and
Google Home, then restore it. In manual Eco mode the API does not allow
target changes; check status before deciding on a different test.

To withdraw control, set `control` back to `false` and restart. To disconnect
entirely, run `node workspace/nest/setup.mjs forget` on the Mac and unlink
the project in [Google Partner Connections][connections]. Compare the
thermostat's normal operation in Google Home after disconnecting.

## Google Home speakers and displays

The **Google Home** panel shows reachability, volume and mute for individual
Google Home speakers and Nest speakers and displays that use Google Cast.
Choose a device, then **Apply volume**, **Mute** or **Unmute**. Group
management, playback, announcements, microphones and cameras stay in
Google Home. The controls use the Mac's local network and the same
[PyChromecast environment](../projector/README.md#using-the-remote) as the
TV remotes. They do not need Device Access or a Google login.

1. With the LAN check approved, compare the name, model and IP shown in
   Google Home with Bonjour on the workspace Mac. `dns-sd -B _googlecast._tcp local.`
   lists advertised instance names. Resolve the confirmed instance with
   `dns-sd -L 'INSTANCE' _googlecast._tcp local.` to see its port, hostname
   and TXT record. Use the `id` value as the receiver UUID, with hyphens
   after digits 8, 12, 16 and 20. A name in the gateway inventory alone
   cannot identify a receiver.
2. In the same private workspace directory save `google-home.json` with
   mode `0600`, replacing these examples. Add one entry per confirmed
   device. Use a unique lowercase `id` and a label you recognize.

   ```json
   [
     {
       "id": "example-speaker",
       "label": "Example speaker",
       "host": "192.168.1.50",
       "instance": "Google-Home-Mini-00000000000000000000000000000001",
       "receiver": "00000000-0000-0000-0000-000000000001",
       "control": false
     }
   ]
   ```

3. Start the updated workspace. Confirm the volume for the selected
   speaker or display before enabling `control` in its binding and
   restarting. Once approved, test a small volume change, read it back
   in Google Home, and restore the previous level.

The Mac checks the receiver UUID, advertised model, port and IP before
connecting. The dashboard stops using a binding when it changes. To
disconnect one device, remove its entry and restart the workspace.

[thermostat]: https://developers.google.com/nest/device-access/api/thermostat
[registration]: https://developers.google.com/nest/device-access/registration
[setup]: https://developers.google.com/nest/device-access/get-started
[connections]: https://nestservices.google.com/partnerconnections
