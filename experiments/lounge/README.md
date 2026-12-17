# lounge.fyi

A private third place for a few people. Name a lounge, invite a friend and
leave something for their next visit. Each lounge has a feed, pinned posts,
plans with RSVPs, and **Marginalia**: handwritten notes on paper or photos
with optional place hints. The web version shows the drawing to the whole
lounge. It does not use GPS, AR anchors or a visit requirement.

## Try two seats on one computer

Use Node 24 LTS or newer. From `experiments/lounge`:

```sh
npm ci
npm start
```

1. Open <http://127.0.0.1:4757/>. Each new browser that arrives without an
   invitation gets its own starter lounges, sample people and examples.
2. Click **+** beside **Your lounges** (inside the menu on a phone). Enter
   a lounge name, icon and your own display name. Use **Invite** to make a
   single-use link. Creating another link replaces the previous one.
3. Open the link in a different browser or a private window on this computer.
   Join within 24 hours. Everyone who joins can see the full history.
4. Post, draw, reply or make plans. A visible tab refreshes every six seconds
   and on return. The host can click the member count to remove someone.
   Removed members lose server access, including to image URLs. Copies they
   already made cannot be recalled.

This is a loopback preview. SQLite lives in the ignored `data/` directory;
`LOUNGE_DATA` and `PORT` override the directory and port. Guest access uses
a 30-day browser cookie. Clearing it or losing the session loses access to
an unlinked profile. The database and images persist across server restarts.
For checks, use `npm test` (in-memory SQLite) and `npm run build`.

## Atmosphere sign-in

To enable the optional [AT Protocol OAuth](https://atproto.com/guides/auth)
client, start the preview with `LOUNGE_OAUTH=1 npm start` instead. Use the
numeric loopback URL above. The SDK uses a native loopback client with an
in-memory, ten-minute authorization state. The callback is bound to the
initiating browser and rotates its local session.

* Open your profile, choose **Link this profile**, enter your handle and
  continue to your account provider. Only the `atproto` identity scope is
  requested. The server uses the verified DID, never a typed handle, for
  account lookup. It discards the OAuth credentials after sign-in.
* In a fresh browser use **Return to a linked profile**. That switches to
  the original local person and memberships. It does not merge guests.
* An invitee can sign in before joining. The pending link stays in that tab
  during OAuth; accepting the invitation is a separate action.

## From local lounges to AT Protocol Spaces

[spaces.mjs](spaces.mjs) defines draft `fyi.lounge.room` and record schemas
with `@atproto/lex-schema`. The local store validates new shared records against
them. Each lounge has a distinct key and one host. Records have one room,
one author and a stable key. The host controls invitations and pins; members
author their own notes, replies, hearts, plans and RSVPs. Bookmarks, read
state, invite secrets and browser sessions stay outside those records.

Signing in **does not publish or synchronize data**. `rooms.spaceUri` stays
null locally. The next integration is a new, empty lounge on supporting
PDSes, using the [Spaces SDK](https://atproto.com/guides/spaces-data):

1. Request the necessary Space scopes separately from sign-in. Use the
   verified host's authenticated agent with
   `SpaceClient.createSpace(agent, lounge, spaceOptions(room.id))`. Store
   the resulting `at:space/{authority}/fyi.lounge.room/{skey}` reference.
2. Use `memberspace` grants by verified DID. An invite link alone must never
   replace a grant. Require current Space access for records and blobs.
   Keep audiences separate: all readers can read the whole Space, and
   [Spaces](https://atproto.com/guides/spaces) are not end-to-end encrypted.
3. Write through each author's own agent. Replace local `urn:uuid:` subjects
   with Space record URIs and local JPEG attachments with blob references.
   Use authenticated fetch and [Space sync](https://atproto.com/guides/space-sync);
   purge cached views on revocation. Exercise a host, a member on a second
   PDS, an outsider and a removed member, including reconnects and blob reads.

## Assets

The illustration, handwriting and synthesized radio loops are local. DM Sans
and Fraunces ship through Fontsource; icons are from Lucide. The starter
images are local crops from [Unsplash](https://unsplash.com/license):
[lake](https://images.unsplash.com/photo-1470770841072-f978cf4d019e),
[coffee](https://images.unsplash.com/photo-1495474472287-4d71bcdd2085),
[Alex](https://images.unsplash.com/photo-1506794778202-cad84cf45f1d),
[Maya](https://images.unsplash.com/photo-1494790108377-be9c29b29330),
[Omar](https://images.unsplash.com/photo-1500648767791-00dcc994a43e),
[Liv](https://images.unsplash.com/photo-1531123897727-8f129e1688ce),
[Kat](https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91) and
[Jules](https://images.unsplash.com/photo-1531746020798-e6953c6e8e04).
Names and sample conversations are fictional.
