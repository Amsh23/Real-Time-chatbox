# MikuVerse — Watch, Chat, Vibe

Free fan community frontend for Hatsune Miku × Kasane Teto, hosted on GitHub Pages with Supabase Realtime.

## Live site
https://amsh23.github.io/Real-Time-chatbox/

## Character artwork & attribution
- Hatsune Miku official illustration: Hatsune Miku, © Crypton Future Media, Inc. 2007. Non-commercial CC BY-NC 3.0 terms: https://piapro.net/intl/en_for_creators.html
- Kasane Teto official illustration by 線: © 線 / 小山乃舞世 / TWINDRILL. Official guidelines: https://kasaneteto.jp/guidelines/character.html
- Unofficial fan-made project; not affiliated with Crypton Future Media or TWINDRILL.

## Features
- Character-art themed responsive interface.
- Room invite links use #room=ROOM_KEY.
- Shared room directory, persistent chat history, realtime chat and online presence via Supabase.
- Emoji sticker messages stored as chat messages.
- Direct MP4/WebM video sync (play/pause/seek) and YouTube embeds. YouTube controls are not synced.

## Setup
1. Run the full `supabase-schema.sql` in Supabase SQL Editor.
2. Ensure `messages` is enabled in the `supabase_realtime` publication.
3. Keep only the public publishable/anon key in `config.js`. Never expose service_role or secret keys.
4. Test with two browsers.

## Important
- Without Supabase setup, the site is local/offline and messages are not shared across devices.
- Anonymous starter policies make room names and chat messages public. Do not share sensitive information. Add Auth, rate limits, moderation and stricter RLS before larger public use.
- External streaming sites may block embeds. No DRM bypass, proxying or unauthorized re-streaming.
- Voice/video calls, custom sticker uploads and account authentication are not included yet.
