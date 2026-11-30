# MikuVerse — Watch, Chat, Repeat

A responsive anime-inspired watch-party and community chat interface with a Miku × Teto color palette.

## Live site

**GitHub Pages:** https://amsh23.github.io/Real-Time-chatbox/

The site is deployed from this folder by the GitHub Actions workflow at [mikuverse-pages.yml](../.github/workflows/mikuverse-pages.yml). Every push affecting `mikuverse/` triggers a new deployment.

## What's included

- Responsive landing page and three starter rooms.
- Room chat UI, local chat history, nickname editing and sticker picker.
- Create-room flow and invite-link copying.
- Optional Supabase integration for shared realtime messages, message history and online presence.
- Watch area for direct video URLs and YouTube embeds.
- Realtime play/pause/seek broadcast for direct HTML5 video sources when Supabase is configured.

## Run locally

No build step is required.

1. Open `index.html` in a browser, or serve this folder with a local static server.
2. In local mode, messages are stored in that browser's localStorage. They are not shared with other devices.
3. For shared chat, configure the Supabase project already connected in `config.js` and apply the database schema below.

## Enable realtime chat and persistent history

1. Open your Supabase project's **SQL Editor**.
2. Run the contents of [supabase-schema.sql](./supabase-schema.sql).
3. In **Database → Publications**, enable the `messages` table in `supabase_realtime`.
4. Reload the site in two browser windows and join the same room to test shared messages and presence.

**Security note:** the included SQL is a public starter policy: visitors can read and post messages. Do not use it for private conversations or sensitive information. Before a public launch, add Supabase Auth, room membership, stricter row-level security, rate limiting, moderation and abuse reporting. The browser config contains only the public publishable key. Never put a Supabase `service_role` key in browser code.

## Video / watch-party notes

- Direct MP4/WebM/HLS URLs that the browser can play are the best fit for synchronized playback.
- When Supabase is connected, play, pause and seek events for direct HTML5 videos are broadcast to people in the same room.
- YouTube links are embedded using the privacy-enhanced player, but this starter does not synchronize YouTube's player controls.
- Many streaming services block embedding or prohibit restreaming. MikuVerse does not host, proxy, scrape or bypass DRM for video. Share only sources you are authorized to use and follow each platform's terms.

## Current scope

This is a working frontend starter, not a fully production-ready streaming service. It does not yet include account registration, private room permissions, file uploads for custom sticker packs, voice/video calls, moderation tools or a media catalog. Real shared chat and presence require the SQL setup and Realtime publication step above.

## Tech

Vanilla HTML, CSS and JavaScript · Supabase JS v2 · Supabase Postgres + Realtime · GitHub Pages.

Unofficial fan-made concept. Hatsune Miku and related character names belong to their respective rights holders. This project is not affiliated with Crypton Future Media or the creators of Kasane Teto.
