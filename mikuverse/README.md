# MikuVerse — Watch, Chat, Repeat

A responsive anime-inspired watch-party and community chat interface with a Miku × Teto color palette.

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
3. For shared chat, create a Supabase project and follow the setup below.

## Enable realtime chat and persistent history

1. Create a project at [Supabase](https://supabase.com/).
2. Open **SQL Editor** and run the contents of [supabase-schema.sql](./supabase-schema.sql).
3. In **Project Settings → API**, copy the Project URL and the anon/publishable key.
4. Paste those two public values into [config.js](./config.js):

   ```js
   window.MIKUVERSE_CONFIG = {
     supabaseUrl: "https://YOUR-PROJECT.supabase.co",
     supabaseAnonKey: "YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY"
   };
   ```

5. In **Database → Publications**, enable the `messages` table in `supabase_realtime`.
6. Reload the site in two browser windows and join the same room to test shared messages and presence.

**Security note:** the included SQL is a public starter policy: visitors can read and post messages. Do not use it for private conversations or sensitive information. Before a public launch, add Supabase Auth, room membership, stricter row-level security, rate limiting, moderation and abuse reporting. Never put a Supabase `service_role` key in browser code.

## Video / watch-party notes

- Direct MP4/WebM/HLS URLs that the browser can play are the best fit for synchronized playback.
- When Supabase is connected, play, pause and seek events for direct HTML5 videos are broadcast to people in the same room.
- YouTube links are embedded using the privacy-enhanced player, but this starter does not synchronize YouTube's player controls.
- Many streaming services block embedding or prohibit restreaming. MikuVerse does not host, proxy, scrape or bypass DRM for video. Share only sources you are authorized to use and follow each platform's terms.

## Current scope

This is a working frontend starter, not a fully production-ready streaming service. It does not yet include account registration, private room permissions, file uploads for custom sticker packs, voice/video calls, moderation tools or a media catalog. The included sample room activity is illustrative; real presence appears after Supabase is configured.

## Tech

Vanilla HTML, CSS and JavaScript · Supabase JS v2 (optional) · Supabase Postgres + Realtime.

Unofficial fan-made concept. Hatsune Miku and related character names belong to their respective rights holders. This project is not affiliated with Crypton Future Media or the creators of Kasane Teto.
