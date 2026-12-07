# missim-poll

Mobile Hebrew poll. Two surveys, secret result pages, a password-protected organizer dashboard, and a projector screen that opens voting.

Question text, option ids, and the secret result slugs live in `src/config/questions.ts`.

| Survey | Id | Options |
| --- | --- | --- |
| Individuals | `q1` | `ashdod`, `jerusalem`, `ta1` |
| Companies | `q2` | `ta_center`, `nof_hagalil`, `maam_rehovot` |

## Pages

There is no navigation between the public pages. `/` and any unknown path render “העמוד לא נמצא”.

| Page | URL | Who |
| --- | --- | --- |
| Personal vote | `/personal?id=<8 characters>` | Anyone with an authentic link. Shows the survey whose minute is running |
| Results, individuals | `/<q1 resultsSlug>` | Anyone |
| Results, companies | `/<q2 resultsSlug>` | Anyone |
| Organizer dashboard | `/dashboard` | Editor session |
| Preset editor | `/dashboard/settings` | Editor session |
| Projector menu | `/launchme` | Editor session |
| Launch screen | `/launchme/launch/q1`, `/launchme/launch/q2` | Editor session |
| Projector results | `/launchme/results/q1`, `/launchme/results/q2` | Editor session |

The result slugs are secret, so they are not listed here. Read them from `src/config/questions.ts`. An old vote slug renders “העמוד לא נמצא”.

Unknown question ids under `/launchme/launch/` and `/launchme/results/` return 404.

**Personal vote.** `/personal?id=` is the only ballot. The id is 7 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` plus a check character signed with the voter secret. A bad id shows “הקישור אינו נכון”. With no minute running, the page shows “אין הצבעה פעילה”. While a minute is running it shows that survey’s three options. The same link can vote once on each survey. After a counted vote it shows “תודה, ההצבעה נקלטה” until that minute ends.

**Dashboard.** `/dashboard` shows live voter totals and combined percentages for both surveys. It updates from `GET /api/editor/stream`. It can also mint personal links. Nothing is stored until one of those links votes. `/dashboard/settings` edits the preset percentages and resets the round.

**Projector.** `/launchme` is a four-button menu. The first time a launch screen is opened it starts a 60-second minute for that category and every personal page shows its options. Refreshing keeps the same end time. Closing the page does not end the minute. The screen shows the live total and a countdown that turns red at 10 seconds. At 0 it says “ההצבעה הסתיימה” and shows “הוסף דקה”, which starts another 60 seconds. Opening the screen again after 0 does not start a minute by itself. Opening the other category for the first time makes that category the active minute. The results screens show the same ranked list as the public result pages, sized for a projector.

Pages that need an editor session show a password form until `POST /api/editor/login` succeeds. The session cookie lasts 30 days.

## API

JSON errors look like `{ "ok": false, "error": "…" }`. Success is `{ "ok": true }` unless noted. Editor routes check the `editor_session` cookie and return `401` when it is missing or wrong.

### `POST /api/vote`

Cast one vote. No cookie.

```json
{ "questionId": "q1", "optionId": "ashdod", "id": "AB3K9PQX" }
```

`questionId` is `q1` or `q2`. `optionId` must belong to that survey. `id` is an 8-character personal link id whose last character matches the server-side check.

| Status | When |
| --- | --- |
| `200` | Vote counted |
| `400` | Bad JSON, unknown question or option, or an id that does not check |
| `403` | That survey is not the running minute |
| `409` | This personal id already voted in the current round |
| `503` | Redis is unset, or the ballot changed twice in a row |

A vote counts only while `voting:round` names that survey and its end time is still ahead. The server stores an HMAC of the id, not the id itself.

### `POST /api/editor/login`

```json
{ "password": "…" }
```

On success, sets an httpOnly `editor_session` cookie (`SameSite=Lax`, `Secure` in production, 30 days). `401` for a wrong password. `500` when `EDITOR_PASSWORD` is unset.

### `GET /api/editor/stream`

Server-sent events for the dashboard. Requires an editor session.

Emits `event: results` whenever the snapshot changes. `data` is both surveys:

```json
{
  "q1": {
    "total": 12,
    "options": [{ "id": "ashdod", "label": "אשדוד", "percent": 40 }]
  },
  "q2": { "total": 0, "options": [] }
}
```

`options` is ordered by combined score. Comment pings (`: ping`) keep the connection alive. The stream closes after about 280 seconds; `EventSource` reconnects on its own.

### `POST /api/editor/presets`

Save preset percentages for both surveys. Requires an editor session. Each survey’s values must be finite numbers from 0 to 100, at most two decimal places, and sum to exactly 100.

```json
{
  "q1": { "ashdod": 40, "jerusalem": 35, "ta1": 25 },
  "q2": { "ta_center": 50, "nof_hagalil": 30, "maam_rehovot": 20 }
}
```

`400` when the body is incomplete or a survey does not sum to 100. `503` when Redis is unset.

### `POST /api/editor/reset`

No body. Requires an editor session. Deletes every vote and voter hash for both surveys, the active minute, and both “screen has been opened” flags, then rotates the ballot token. The next open of each launch screen starts a fresh minute, and the same personal links can vote again. Saved presets stay as they are. `503` when Redis is unset.

### `POST /api/editor/personal-links`

Mint personal vote URLs. Requires an editor session. The links are not written to Redis.

```json
{ "count": 20 }
```

`count` is an integer from 1 to 200. Success is `{ "ok": true, "links": ["https://host/personal?id=…"] }`. `400` for a bad count, `503` when Redis is unset.

### `GET /api/personal/status?id=<id>`

What `/personal` polls about once a second. No editor session.

| `state` | When |
| --- | --- |
| `invalid` | Missing id, wrong shape, or check character does not match |
| `idle` | Authentic id, and no minute is running |
| `open` | The running survey, its options, and `endsAt` |
| `voted` | This id already voted in that minute. Includes `endsAt` |

`503` when Redis is unset and the id is well formed.

### `POST /api/launch/[questionId]/round`

Starts or extends the minute. Requires an editor session. `questionId` is `q1` or `q2` (`404` otherwise).

```json
{ "action": "open" }
```

`open` starts a 60-second minute the first time that screen is used. While that category is already the running minute, it returns the same `endsAt`. After the minute has ended, or while the other category is running, it returns `{ "ok": true, "status": "ended" }` and does not move the clock.

`extend` sets this category’s minute to 60 seconds from now. People who already voted stay voted.

A running response is `{ "ok": true, "status": "running", "endsAt": 1730000000000, "serverNow": 1729999940000 }`. The projector counts down `endsAt - serverNow`, so a laptop clock that is a few seconds off still starts at 1:00. `400` for a bad body, `503` when Redis is unset.

### `GET /api/launch/[questionId]/stream`

Server-sent events for one launch screen. Requires an editor session. `questionId` is `q1` or `q2` (`404` otherwise).

Emits `event: count` when the total number of votes changes. `data` is that integer. Emits `event: round` when this screen’s deadline changes. `data` is `endsAt|serverNow`, or `0|serverNow` when this category is not the running minute. Same ping and ~280 second lifetime as the editor stream. Leaving the page does not close the minute.

## How a round works

1. Sign in on `/dashboard` (or `/launchme`) with `EDITOR_PASSWORD`.
2. On `/dashboard/settings`, save preset percentages that sum to 100 for each survey.
3. Press Reset so test votes are gone.
4. On `/dashboard`, mint personal links and hand those URLs out. Each link is one voter.
5. Open `/launchme/launch/q1` or `q2` on the projector. The first open starts a 60-second minute, and every personal page shows that survey. Refreshing does not restart it.
6. Watch the total and the countdown on the launch screen, or both surveys on `/dashboard`. At 0 the personal pages go back to “אין הצבעה פעילה”.
7. Press “הוסף דקה” for another minute. Opening the launch screen again does not do that by itself.
8. Show results from the secret result URL or from `/launchme/results/q1` or `q2`.
9. Open the other launch screen when that category should vote. The same personal links vote once there too.

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

`.env.local` needs:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `EDITOR_PASSWORD`

`VOTER_HASH_SECRET` is optional. When it is unset, the server generates a pepper and stores it in Redis. It is never sent to the browser. Set it (at least 16 characters) when you want the same hashes across Redis databases.

Create a free Redis database at [Upstash](https://upstash.com) (EU, for example Frankfurt) and copy the REST URL and token. Without those variables the pages still render, and voting, saving, and reset return an error.

```bash
npm test
npm run lint
```

## How the score works

Each result is half the live votes and half the preset percentages saved on `/dashboard/settings`. Until a preset is saved, that half is an even split (34 / 33 / 33). With zero votes, the page shows the preset percentages alone. The page shows the three options ordered by the combined score. Displayed percentages are rounded so they add up to 100.

Each personal link can vote once per survey until reset. The server stores an HMAC of the id. Another person who opens the same link is the same voter. A link whose check character does not match is rejected. Reset on `/dashboard/settings` deletes every vote and those hashes, clears the minute, and lets the same links vote again the next time a launch screen starts. It does not change the saved presets.

## Publish on Vercel

1. Push this folder to its own GitHub repository.
2. Import the repository at [vercel.com](https://vercel.com). Vercel detects Next.js.
3. Add the Upstash Redis integration from the project's storage marketplace, in an EU region. That sets the two `UPSTASH_REDIS_REST_*` variables.
4. Add `EDITOR_PASSWORD` in the project environment variables and redeploy.
5. Open `/dashboard/settings`, save the preset percentages, then press Reset before the real event so test votes are gone.

The free Vercel Hobby plan is for personal, non-commercial use. A company or paid event needs Vercel Pro for the month it runs. Upstash's free tier covers a few thousand votes.

## Branding

Drop `logo.svg`, `logo.png`, or `logo.webp` into `public/`. It shows at the top of every page.

To clear a saved preset from Redis and return that survey to the even split: `DEL preset:q1` or `DEL preset:q2`. Reset on `/dashboard/settings` is the way to clear votes (`votes:q1`, `votes:q2`, `voters:q1`, `voters:q2`, `voting:round`, `voting:opened:q1`, `voting:opened:q2`, and the ballot version).
