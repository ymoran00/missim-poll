# missim-poll

Mobile Hebrew poll. Two surveys, two result pages, and a password-protected editor.

## Pages

| Page | URL |
| --- | --- |
| Survey, individuals | `/k7m2xq9p` |
| Results, individuals | `/n4w8hj3c` |
| Survey, companies | `/p9r5td2f` |
| Results, companies | `/b3y6lc8a` |
| Organizer dashboard (live results) | `/dashboard` |
| Preset editor | `/dashboard/settings` |

`/` and any other path return 404. There is no navigation between pages.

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

Each result is half the live votes and half the preset percentages saved on `/dashboard/settings`. Until a preset is saved, that half is an even split (34 / 33 / 33). The page shows the three options ordered by the combined score. Displayed percentages are rounded so they add up to 100.

Each browser fingerprint can vote once per survey in a round. The server stores an HMAC of the FingerprintJS visitor id, so clearing site data or opening a private window usually still counts as the same voter. Another person on the same network can vote. Reset on `/dashboard/settings` deletes every vote and those hashes, and lets people vote again. It does not change the saved presets. A different browser, or a forged visitor id, can still cast another vote.

## Publish on Vercel

1. Push this folder to its own GitHub repository.
2. Import the repository at [vercel.com](https://vercel.com). Vercel detects Next.js.
3. Add the Upstash Redis integration from the project's storage marketplace, in an EU region. That sets the two `UPSTASH_REDIS_REST_*` variables.
4. Add `EDITOR_PASSWORD` in the project environment variables and redeploy.
5. Open `/dashboard/settings`, save the preset percentages, then press Reset before the real event so test votes are gone.

The free Vercel Hobby plan is for personal, non-commercial use. A company or paid event needs Vercel Pro for the month it runs. Upstash's free tier covers a few thousand votes.

## Branding

Drop `logo.svg`, `logo.png`, or `logo.webp` into `public/`. It shows at the top of every page.

Question text and the secret slugs live in `src/config/questions.ts`.

To clear a saved preset from Redis and return that survey to the even split: `DEL preset:q1` or `DEL preset:q2`. Reset on `/dashboard/settings` is the way to clear votes (`votes:q1`, `votes:q2`, `voters:q1`, `voters:q2`, and the ballot version).
# missim-poll
