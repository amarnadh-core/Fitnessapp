# Adventure API

The Spring Boot module uses the existing account, H2 database and security configuration. Spring serves the exported Expo client at `/mobile`. The authenticated `GET /api/mobile` returns the current profile, session history, unfinished session, squad, activity, invite metadata and server clock. Request private route points separately when viewing a session. Start the API with `.\mvnw.cmd spring-boot:run` in this folder. The default address is `http://127.0.0.1:8080`.

## Authentication and time

Keep the session cookie. Fetch `GET /api/session` and send its token as `X-CSRF-TOKEN` on every write, including login and logout. In default guest mode, send POST /api/guest with {"username":"your_name"} once. Restore using an empty JSON object and the device cookie. Fetch a fresh token after either request. Password login is optional and requires the password mode setting. Use JSON for adventure requests.

Days reset at 00:00 UTC and weeks begin on Monday. A session needs positive active time to qualify. Its finish date determines its credit day. Strength logs and planned routines stay separate from recorded adventure sessions.

## Recording

### Training history for the mobile client

The strength tracker and the adventure recorder share authentication. Three read endpoints mirror the exercise library and progress charts:

- `GET /api/training/catalog` lists the built-in exercises used by the existing workout form.
- `GET /api/training/exercises?search=row&muscle=Back&equipment=Barbell` adds the signed-in user's custom exercises from workouts and routines. Filters are optional. Unclassified custom exercises use Other for both fields.
- `GET /api/training/progress?exercise=Squat&from=2026-12-01&to=2026-12-31` returns daily totals and personal records. Dates are optional and inclusive. The records apply to the requested range. A tie keeps the earliest date. Volume is the sum of weight in kg multiplied by reps for each matching set. Multiple sessions on one date appear as one chart point.

### Live session

1. Start with `POST /api/sessions`. Generate a UUID once per session and retain it for retries. Modes are WALK, RUN, RIDE and INDOOR. Only indoor sessions require a place (GYM, HOME or OTHER). Omit checkpoint for free roam.

   ```json
   {"clientId":"a31d3178-c2ac-4178-b4ad-f7a7400f90d2","mode":"WALK"}
   ```

2. Send outdoor fixes to `POST /api/sessions/{id}/points` with latitude, longitude and accuracy in metres. The server accepts GPS accuracy up to 30 m. A weak fix breaks the distance segment while time continues. Pickup radius is 20 m. A coin ID pays once per session. Only the selected checkpoint earns its bonus.
3. Use `POST /api/sessions/{id}/PAUSE`, `RESUME`, `FINISH` or `DISCARD` with no body. These action names are uppercase. Request `GET /api/sessions/active` to restore state. Finishing again returns the receipt.
4. `GET /api/sessions` returns the latest 50 finished sessions. `GET /api/sessions/{id}` returns details. `GET /api/sessions/{id}/route` is for the owner alone. Raw points expire from reads after 30 days. An hourly purge removes expired rows. `DELETE /api/sessions/{id}` hides a finished entry, deletes the route and preserves earned rewards and daily duplicate protection.

### Offline finish

Queue the full set of active intervals locally and replay it with `POST /api/sessions/offline`. Use the same clientId as the original start. Timestamps are ISO-8601 instants. Omit pauses. Replaying an already finished session returns the original receipt. A partial online recording is replaced transactionally using its original mode, place and target. Up to 500 ordered intervals and 5,000 fixes are accepted within a 24-hour span in the past 30 days.

```json
{
  "session":{"clientId":"b120f4b0-888c-4f2e-b835-08b40b689341","mode":"INDOOR","place":"HOME"},
  "intervals":[{"start":"2026-12-28T08:00:00Z","end":"2026-12-28T08:03:00Z"}]
}
```

For an outdoor interval, add an ordered `samples` array of objects shaped like `{"at":"2026-12-28T08:01:00Z","fix":{"latitude":1,"longitude":2,"accuracy":6}}`. The client is responsible for durable local storage and retries. Session and location reports are client-supplied beta data.

### Location catalog

`POST /api/targets/nearby` takes latitude and longitude in the body and returns straight-line distances within 2 km. The catalog starts empty. If no configured checkpoint is in the results, the API offers a personal return-to-start loop with ID `@start`. Its first accepted GPS point is the origin. A user must reach at least 50 m away, then come back within 20 m. The server returns `leftOrigin` and `reached` and excludes this loop from the catalog coin bonus. Configure verified targets in external Spring properties. Each `adventure.targets.<id>` entry takes kind (COIN or CHECKPOINT), name, latitude, longitude, and optional surface, access and lighting notes. Pass the returned ID as the session checkpoint. Test coordinates are confined to the test context.

## Personal progress and privacy

- `GET /api/me` returns balance, XP, weekly activity, achievements, souvenirs, goal, preferences, blocks and wardrobe prices. Only the first qualifying session per UTC day gives 10 XP. Every 100 XP adds a level. Award one coin per pickup, three per distinct checkpoint per day, and two for the first indoor session per day. The combined daily limit is 30 coins.
- `PUT /api/me/goal` takes `{"days":3}` or `{"days":null}` to skip. Changes take effect next Monday. `PUT /api/me/rest` marks today as rest. `PUT /api/me/notifications` takes `{"notifications":true}` and saves preference only. The default is off.
- `PUT /api/me/wardrobe/{item}` buys and equips, or equips an owned item for free. Use the item IDs returned in the profile. `DELETE /api/me/wardrobe/equipped` removes the equipped item.
- `PUT /api/me/blocks/{name}` blocks a squad peer and leaves the shared squad. `DELETE` on the same path removes the block. `POST /api/me/reports` accepts a reason and exactly one of username or targetId. Reports go to private database storage for review.
- `DELETE /api/me` requires the exact username in the password field in guest mode, or the current password in password mode. This removes account data, including the private training log, routines and schedule, and expires other sessions in this server process.

## Private squads

- `POST /api/squad` takes `{"name":"Trail friends"}`. A founder can invite others. The weekly expedition starts at two members, locks its target to twice the starting size, and allows up to eight members. Only one squad membership is allowed. `GET /api/squad` shows current members, their contribution days, avatars and weekly totals.
- `POST /api/squad/invites` returns an ID and a single-use token valid for 72 hours. Share the token privately. `GET /api/squad/invites` omits the token. Revoke with `DELETE /api/squad/invites/{id}`. Accept with `POST /api/squad/join` and `{"token":"..."}`. Leave with `DELETE /api/squad/membership`.
- `GET /api/squad/activity` returns the current week's contributions and milestone. Only days, names, contributions and reactions appear. Use `PUT /api/squad/activity/{id}/reaction` with `{"kind":"CHEERS"}` or NICE_WORK or WELL_DONE. Delete the reaction at the same URL.
- Each first qualifying day contributes once during active membership. A completed expedition grants the current members a dated souvenir. Deleting a session retains the daily contribution. Deleting the account removes its named feed entries.
