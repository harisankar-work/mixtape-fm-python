# mixtape.fm

**A love letter, told through music.** Pick up to 20 YouTube tracks, write something personal, choose a player, and send a digital gift.

## Live demo

- Create a mixtape with at least one YouTube song, then copy its gift link. [Open the studio](https://mixtape-fm.vercel.app/)
- See what a recipient gets. Select **Open your gift** to reveal the dedication and find “Carefree” by Kevin MacLeod. If YouTube blocks embedded playback, use **Open on YouTube**. [Open the sample gift][sample-gift]

![The mixtape.fm studio and its live cover preview](docs/screenshots/studio.jpg)

## Make a mixtape

1. Paste at least one YouTube link or ID and click **Add tracks**. Arrange the songs, edit titles, and add a note to each track.
2. Add a dedication, pick artwork, and choose a player. Wrap it as a gift if you want the recipient to open it first.
3. Open **Share**, select **Burn mixtape**, then **Copy link** and send the complete link to the recipient. They can open it without an account. If you enable password protection, send the password separately.
4. Open **My mixtapes** to resume a draft, duplicate a mix, or export a backup. The library lives in this browser.

| Player | Interaction |
| --- | --- |
| [CD player](docs/screenshots/cd.jpg) | Open the jewel case, read the liner notes, and play the iridescent disc. |
| [Cassette tape](docs/screenshots/cassette.jpg) | Play, stop, and flip between recorded sides. |
| [iPod Classic](docs/screenshots/ipod.jpg) | Browse the track menu with a keyboard-accessible click wheel. |
| [Scrapbook](docs/screenshots/scrapbook.jpg) | See the artwork and song notes on a paper spread. |
| [Webcore](docs/screenshots/webcore.jpg) | Play tracks in a retro window with a decorative visualiser. |

[Mobile studio in dark mode](docs/screenshots/mobile-dark.jpg)

## How it works

Next.js App Router exports static pages for the studio and recipient player. Strict TypeScript and Zod validate imports and links. React, Tailwind, Motion, Lucide, and dnd-kit handle the UI. One playback hook coordinates the five player layouts and loads the official YouTube IFrame API after a listener starts playback. It surfaces embed failures with retry, skip, and open-on-YouTube actions. The browser tries the official YouTube oEmbed endpoint and falls back to manual titles.

New gifts store versioned, DEFLATE-compressed Base64URL in a URL fragment. Ordinary page requests omit the fragment. Anyone with a standard link can read its contents. Password protection uses PBKDF2-SHA-256 with 600,000 iterations, a random 16-byte salt, and AES-256-GCM with a random 12-byte IV. Send the password separately. A leaked link can be attacked offline, so choose a strong passphrase.

The decoder caps link payloads at 16,000 characters and expanded JSON at 100,000 bytes. Legacy Python zlib links still open via the original `?mix=` parameter when pointed at the new app, subject to these bounds and safe image URL validation. The legacy query parameter travels in the HTTP request. The original Streamlit code is available at Git commit `8d4e7fe`.

IndexedDB stores drafts and localStorage stores progress and preferences, with localStorage as a draft fallback. Export a backup before clearing browser data. A service worker caches the essential studio and recipient files. Fonts and optional features are cached when used. If another tab changes a draft, you can reload the saved version or keep your edits in a separate copy. Playback needs a connection to YouTube, which receives traffic when requesting metadata, thumbnails, or playback. External cover hosts receive image requests. Uploaded covers are resized and travel inside the link.

## Run and test

Use Node.js 24.

```sh
npm ci
npm run dev
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm test` runs Vitest unit and format integration tests. Playwright uses Chromium on the production export and covers creation, playback state with a controlled YouTube double, share links across sessions, encryption, library restore, offline use, and axe rules. You can set `MIXTAPE_BASE_URL` to exercise a public deployment or `MIXTAPE_CHROMIUM` to use an installed Chromium.

## Deploy on Vercel Hobby

Use `main` for production deployments on Vercel Hobby. The project serves [mixtape.fm](https://mixtape-fm.vercel.app/) on a free domain and has no required environment variables. For a manual production deploy, run:

```sh
git switch main
npx vercel login
npx vercel link --project mixtape-fm --scope harisankar-dev
npx vercel deploy --prod
```

For automatic releases, connect this repository in Vercel’s **Settings → Git** and use `main` as the production branch. The **Smoke test production** GitHub Actions workflow checks a successful production deployment in mobile Chromium and WebKit profiles. It can also run manually with optional real YouTube playback enabled.

To run the same checks locally, install the browsers with `npx playwright install chromium webkit`, then run `npm run smoke:production` and `MIXTAPE_SMOKE_ENGINE=webkit npm run smoke:production`. Set `MIXTAPE_REAL_YOUTUBE=1` to include playback. For a physical-device check, open the sample gift on iPhone Safari and Android Chrome, start and pause the song, then background and reopen the browser to check that playback can resume.

Recipient links use the public studio domain by default. A separate deployment can set `NEXT_PUBLIC_SHARE_ORIGIN` at build time to use its own public origin.

The Vercel project uses the Other framework preset and serves the static `out/` directory. The app uses no server functions, data store, paid API, or hosted image processing. Hobby is for personal, non-commercial projects. Vercel documents 100 GB in included fast data transfer, 1 million CDN requests, and 100 deployments per day. Usage limits can pause features. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Vercel limits](https://vercel.com/docs/limits)

The share step warns when a gift link is long. Use compact artwork, generated artwork, a shorter dedication, or JSON export if it exceeds the limit. The studio keeps the last generated link for each draft so you can copy the same gift later. Official oEmbed does not provide reliable durations and can be blocked by the network or browser. The recipient shows duration once the YouTube player reports it. Videos can change availability at any time. An externally hosted image may display but refuse a Canvas export if its host blocks cross-origin access.

[sample-gift]: https://mixtape-fm.vercel.app/listen/#mix=z1.eJxFkM1KxDAUhV8lHLepdNrS1uxEcKEOs3QhLkJ6OxPaSUqStpZS8CF8Qp9E4qCzPPB99-esmCB2HEGHniBwz876I8iBWGsdCydizsoGHJ5MQw4C4HCk9KDJhEs0NkT1YIh5a47_5iwXdrJnugWHstOf7TttIKDi1EGGQC5GPxpP4ZfsbSRv2rYscwWO2ckBIriROLxuyEO0svcU2WGBWDeO4KTqPMTbio4WCKRNXld1rpJ2p6qkuEtlUpd5ltR1VhQVVZkiAsekG7Jx_V69HuTT4zinuLbxIB21joh9f36xZ5q0YXupXsg217dxOSp2h-19-wFuIGie
