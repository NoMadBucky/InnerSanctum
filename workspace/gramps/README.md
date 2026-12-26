# Personal Gramps Web

Open <http://127.0.0.1:5055/> on the Docker Desktop Mac. Sign in with the
existing owner account. Outgoing email for resets is unconfigured.
The authoritative tree is **Verified Wisconsin**. The original **Family**
volumes are offline for archival recovery. Keep them intact.
If setup appears on the existing installation, stop and check the mounts.
On a fresh installation, stay on loopback and claim the owner immediately.

## Viewing the tree in Inner Sanctum

Unlock either private dashboard and choose **Home → Genealogy** or
search for the verified tree in the Orb. **Open research** shows matching
active areas and open Personal tasks independently of Gramps. Verify
those leads against the sources before adding anything to the tree.

Selecting Genealogy opens your tree automatically with a
[saved Gramps sign-in](#remembering-a-gramps-sign-in). If you have
no saved sign-in, enter your Gramps details in the panel. Only visible
records in **Verified Wisconsin** enter the tree. Verification follows
the curation of that database. Check individual citations in Gramps Web.
**Open research** disappears while the tree is open.

* A unique match centers your record. For several matches, compare the
  dates and Gramps IDs. If none match, search for the right record.
  **Change start** picks another starting person for this visit only.
* **Browse** opens the furthest generation. Choose a parent's name to
  follow that line back and see its earliest dated birth. Select a row in
  **Generations** to see its members. Parents are one generation back.
  The count includes all recorded parent relationships, including adoption.
  Shared ancestors count once, on their longest line. A warning appears
  if the reader skips a circular link.
* **Earliest birth** opens a direct ancestor with the earliest readable
  birth year. Estimates retain their qualifiers. Ranges, open-ended
  dates, baptisms and deaths do not supply a birth year. The longest
  line can reach a different ancestor, including one with no known date.
* **Family** shows the selected person, their parents, grandparents and
  households. Select a card or choose **Parents**, **Children**, **Siblings**
  or **Partners or co-parents** to move to a relative. With the selected
  person in focus, use ↑, ↓, ← or → respectively. Where there are several
  choices, move through the list with ↑ and ↓, then press Enter.
* **Whole tree** shows every visible person once, including unlinked
  people and separate groups. Each diamond connects members of one
  family. Dashed lines flag a link spanning uneven generation levels.
  Select a person to highlight their immediate family in green and the
  path back to the starting person in gold when they are a direct ancestor.
  The path above the diagram links each intervening person.
* **Expand** gives the diagram more room. Drag to pan, pinch to zoom or
  use **+** and **−**. **Fit all** shows the entire tree. **Center** brings
  the selected person into readable view. With a card in focus, press
  `0` to fit or `1` to center. Escape closes the relative list first,
  then the expanded view. **Restore** returns to the panel.
* Both views use the same selection, search and history. **Previous person**
  retraces your steps. **Back to me** returns to your record. After you
  choose a different start, **Starting person** returns to that person.
  Changing the start resets the path and history for this visit.

Both dashboards use the optional owner-only Mac preference
`~/Library/Application Support/Inner Sanctum/genealogy-start.json`
(`0600`, directory `0700`). Use `{"given":"June","surname":"Reed"}` or
`{"id":"I0003"}` with the desired Gramps display ID. These examples are
fictional. The reader resolves the preference after sign-in. Only matching
indices enter the response. Without a preference the diagram uses the
Gramps home person, a child in a connected family or the first visible
person, and the return button reads **Starting person**.

The [reader](../gramps.mjs) sends the credentials to the fixed loopback
token endpoint on the Mac. It checks the database name before requesting
people or families. The tab receives only names, display IDs, birth and
death event types and dates, family links, starting choices, counts
and load time, plus the result of a requested save. The dashboard
keeps Gramps tokens in memory on the Mac for a single read. It never
persists tokens or family records. A browser password manager may offer
to save credentials separately.

**Close tree**, dashboard lock, reload or the 15-minute limit clears
the display. After closing or expiry, choose **Open my tree** to load
a fresh copy. Reloading `/#genealogy` opens a new copy after dashboard
access is confirmed. The reader stops on
unexpected tree names, incomplete results, more than 5,000 people or
families, or a 30-second timeout. No Gramps port is exposed by the panel.

**Connections → Gramps Web** checks the application page on the host Mac
from either dashboard. **Open Genealogy** returns to the read-only tree.
On localhost, **Open Gramps Web** opens the full app in a separate tab.
That app handles its own sign-in and sign-out. The service stays on loopback.

## Remembering a Gramps sign-in

**Anyone who can access either unlocked dashboard can use the saved
sign-in**, including a [remembered browser](../README.md#stay-signed-in-on-a-personal-browser).
The dashboard only reads the tree. The account itself may have broader
permissions. Prefer a read-only Gramps account if it can see the records
you need.

1. In **Home → Genealogy**, enter your Gramps username and password.
   Select **Remember in Mac Keychain** and choose **Sign in to Gramps**.
   Leave the box unchecked for a single visit.
2. After a complete read of **Verified Wisconsin**, the Mac adds and
   checks one item in its login Keychain. It keeps any existing item.
   If saving cannot be confirmed, reopen Genealogy to check the result.
3. Next time, select **Genealogy** or follow `/#genealogy`. The Mac checks
   for the saved item, signs in and verifies the database. The browser never
   receives the saved credentials. Home never loads the Gramps login in
   the background.
   **Close tree → Sign in once** uses different details for one visit and
   keeps the saved login.
4. To remove or change a saved login, close the tree, choose **Forget
   sign-in** and confirm **Forget on both dashboards**. This removes
   the Keychain item. It leaves the Gramps account, the starting person
   and copies already open in other tabs alone. Lock those tabs to clear
   them immediately. To save a new login, repeat step 1.

If Keychain is unavailable, you can still sign in manually. The item
in Keychain Access has service `local.innersanctum.workspace.gramps`
and account `verified-wisconsin`. Keep credentials out of chat, shell
commands, settings files and the repository.

## Bringing in research

Keep original exports and media in private storage outside the checkout.
Keep unreviewed claims in the private archive and active inquiries.
Do not reimport the original GEDCOM into the verified tree.
For an empty tree, import an extracted Ancestry `.ged` file once, or
use Gramps XML for a Desktop tree. Check names, relationships and citations
against the original. Ancestry exports omit the media files themselves.
See [Gramps import guidance](https://www.grampsweb.org/administration/import/).

Docker volumes persist across restarts. Keep separate encrypted backups
of Gramps XML and media and test a restore before relying on them. For
full service recovery also preserve the stopped stack's volumes together,
including users and secret. No automated backup is configured.

## Local operations

After approval, from this directory on the local Docker context:

```sh
docker compose -p innersanctum-gramps up -d --wait
docker compose -p innersanctum-gramps ps
docker compose -p innersanctum-gramps exec -T worker celery -b redis://queue:6379/0 inspect ping
```

Expect a healthy web service and queue, one worker reply, and only
`127.0.0.1:5055` published. Check the setup or login page and confirm
unauthenticated `/api/people/` returns 401. The services restart with
Docker unless stopped. To roll back the service, run
`docker compose -p innersanctum-gramps down` here. Preserve all volumes;
never add `-v`.

The verified volumes have the `innersanctum-gramps_verified_` prefix.
Compose may warn that the archived volumes have the same labels. Do not
remove them. To reverse the tree switch after approval, stop the stack,
restore the privately saved original Compose file and bring up project
`innersanctum-gramps` with the approved bind address. Verify the original
tree, owner access, search index, anonymous access controls and worker.
Keep both volume sets. Changes made since the switch stay in their own set.

## Optional LAN access

Claim the owner account first. An unclaimed setup page allows the first
visitor to become administrator. Once claimed, with approval, run here:

```sh
GRAMPS_BIND_IP=0.0.0.0 docker compose -p innersanctum-gramps up -d --no-deps --wait web
```

This publishes HTTP on every IPv4 interface, including Tailscale. Use a
trusted LAN or the encrypted Tailscale connection. Avoid router forwarding.
Check the login page from a second device and verify anonymous requests
to `/api/people/` return 401. To revert, repeat with `GRAMPS_BIND_IP=127.0.0.1`.
The same loopback default applies on recreation without the variable.
