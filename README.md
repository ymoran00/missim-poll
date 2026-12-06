# missim-poll

Mobile Hebrew poll. Two surveys, secret result pages, a password-protected organizer dashboard, and a projector screen that opens voting.

Question text, option ids, and the secret slugs live in `src/config/questions.ts`.

| Survey | Id | Options |
| --- | --- | --- |
| Individuals | `q1` | `ashdod`, `jerusalem`, `ta1` |
| Companies | `q2` | `ta_center`, `nof_hagalil`, `maam_rehovot` |

## Pages

There is no navigation between the public pages. `/` and any unknown path render “העמוד לא נמצא”.

| Page | URL | Who |
| --- | --- | --- |
| Survey, individuals | `/<q1 voteSlug>` | Anyone. Votes count only while voting is open |
| Results, individuals | `/<q1 resultsSlug>` | Anyone |
| Survey, companies | `/<q2 voteSlug>` | Anyone. Votes count only while voting is open |
| Results, companies | `/<q2 resultsSlug>` | Anyone |

The slugs are secret, so they are not listed here. Read them from `src/config/questions.ts`.
| Organizer dashboard | `/dashboard` | Editor session |
| Preset editor | `/dashboard/settings` | Editor session |
| Projector menu | `/launchme` | Editor session |
| Launch screen | `/launchme/launch/q1`, `/launchme/launch/q2` | Editor session |
| Projector results | `/launchme/results/q1`, `/launchme/results/q2` | Editor session |

Unknown question ids under `/launchme/launch/` and `/launchme/results/` return 404.

**Public surveys.** Each vote URL shows that survey’s three options. The browser sends a Fingerprint visitor id with the vote. A visitor can vote once per survey per round. The matching results URL shows the three options ordered by the combined score.

**Dashboard.** `/dashboard` shows live voter totals and combined percentages for both surveys. It updates from `GET /api/editor/stream`. `/dashboard/settings` edits the preset percentages and resets the round.

**Projector.** `/launchme` is a four-button menu. A launch screen shows the survey title, a live voter count, and a QR code for that survey’s public vote URL. Opening it is what opens voting for that survey. Leaving the page closes voting. The results screens show the same ranked list as the public result pages, sized for a projector.

Pages that need an editor session show a password form until `POST /api/editor/login` succeeds. The session cookie lasts 30 days.

## API

JSON errors look like `{ "ok": false, "error": "…" }`. Success is `{ "ok": true }` unless noted. Editor routes check the `editor_session` cookie and return `401` when it is missing or wrong.

### `POST /api/vote`

Cast one vote. No cookie.

```json
{ "questionId": "q1", "optionId": "ashdod", "visitorId": "…" }
```

`questionId` is `q1` or `q2`. `optionId` must belong to that survey. `visitorId` is 8–128 characters of letters, digits, `_`, or `-`.

| Status | When |
| --- | --- |
| `200` | Vote counted |
| `400` | Bad JSON, unknown question or option, or invalid visitor id |
| `403` | Voting is closed for that survey |
| `409` | This visitor already voted in the current round |
| `503` | Redis is unset, or the ballot changed twice in a row |

Voting is open only while a launch screen for that survey is connected. Closing the projector page, or leaving the stream idle for about 12 seconds, closes it.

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

No body. Requires an editor session. Deletes every vote and voter hash for both surveys and rotates the ballot token, so the same visitors can vote again. Saved presets stay as they are. `503` when Redis is unset.

### `GET /api/launch/[questionId]/stream?viewer=<id>`

Server-sent events for one launch screen. Requires an editor session. `questionId` is `q1` or `q2` (`404` otherwise).

`viewer` is 32 hex characters. While this connection is open it claims that viewer, which is what opens voting for the survey. It refreshes the claim about once a second. The claim expires about 12 seconds after the last refresh.

Emits `event: count` when the total number of votes changes. `data` is that integer. Same ping and ~280 second lifetime as the editor stream.

### `POST /api/launch/[questionId]/presence`

Release a launch-screen viewer and close voting for that survey once no other viewer remains. Requires an editor session.

```json
{ "viewerId": "<32 hex characters>", "active": false }
```

`active` must be `false`. The launch page sends this with `navigator.sendBeacon` on leave. `400` for a bad body, `404` for an unknown question, `503` when Redis is unset.

## How a round works

1. Sign in on `/dashboard` (or `/launchme`) with `EDITOR_PASSWORD`.
2. On `/dashboard/settings`, save preset percentages that sum to 100 for each survey.
3. Press Reset so test votes are gone.
4. Open `/launchme/launch/q1` or `q2` on the projector. Voting for that survey stays open only while this page is up. Share the QR code, which points at that survey’s vote slug.
5. Watch totals on the launch screen or both surveys on `/dashboard`.
6. Show results from the secret result URL or from `/launchme/results/q1` or `q2`.
7. Leave the launch screen when voting should stop. A later vote gets `403`.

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

Each browser fingerprint can vote once per survey in a round. The server stores an HMAC of the Fingerprint visitor id, so clearing site data or opening a private window usually still counts as the same voter. Another person on the same network can vote. Reset on `/dashboard/settings` deletes every vote and those hashes, and lets people vote again. It does not change the saved presets. A different browser, or a forged visitor id, can still cast another vote.

## Publish on Vercel

1. Push this folder to its own GitHub repository.
2. Import the repository at [vercel.com](https://vercel.com). Vercel detects Next.js.
3. Add the Upstash Redis integration from the project's storage marketplace, in an EU region. That sets the two `UPSTASH_REDIS_REST_*` variables.
4. Add `EDITOR_PASSWORD` in the project environment variables and redeploy.
5. Open `/dashboard/settings`, save the preset percentages, then press Reset before the real event so test votes are gone.

The free Vercel Hobby plan is for personal, non-commercial use. A company or paid event needs Vercel Pro for the month it runs. Upstash's free tier covers a few thousand votes.

## Branding

Drop `logo.svg`, `logo.png`, or `logo.webp` into `public/`. It shows at the top of every page.

To clear a saved preset from Redis and return that survey to the even split: `DEL preset:q1` or `DEL preset:q2`. Reset on `/dashboard/settings` is the way to clear votes (`votes:q1`, `votes:q2`, `voters:q1`, `voters:q2`, and the ballot version).
