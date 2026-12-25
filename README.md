# Kristance

A free, private, Home-Screen iPhone web app (PWA) made for two people in a long-distance relationship.

> **Current status:** **Version 1 complete + V2 Steps 1–3 (Partner Pulse, Daily Question & Immersive Plushie Room) built!**

## Features

- **Partner Pulse & gentle check-ins (V2):** Partner's live local clock, manual-city weather via free Open-Meteo (default **°F**, zero GPS tracking), encrypted cozy status (auto-fades after 12h), and one-tap gentle check-ins (*"Thinking of you"*, *"I miss you"*, *"Rough day — send hugs"*, *"Proud of you"*, *"Sweet dreams"*) with generic lock-screen alerts and a 30-min calm cooldown.
- **Daily Question — blind reveal (V2):** One encrypted couple prompt per day (60 curated questions across 5 categories). Neither partner sees the other's answer until both reply; completing the pair awards **+4 Cozy Snacks** and saves to a private **Journal**.
- **Encrypted Doodle Board (V2):** Quick finger-drawn sketches and sticky notes stored as encrypted vector strokes (`AES-GCM-256`) with 4 paper tints, 6 inks, eraser, brush sizes, favorites (kept past 30 days), and 1080px PNG export to iPhone.

- **Hourly vlogs:** Local waking-hour prompts (with low-key mode and pause), 2–4 second video clips with optional captions, side-by-side daily timeline with neutral *"busy or asleep"* cards for missed hours, sequential daily playback, and emoji or voice-note reactions.
- **Immersive Cozy Care Plushie Room (V2):** All 10 stuffed animal kids roam freely around a cozy room with a live time-of-day window, pop floating **`❤️` (cuddle)** and **`🍪` (snack)** request bubbles, speak personality quips, and let you upgrade Cuddle Power with **Hearts** (*Fluffier Hugs, Heart Magnet, Happy Tummies, Music Box* away hearts, *Snuggle Pile* multiplier). Includes 4 synced room themes (*Linen Loft, Starlight Attic, Sunlit Conservatory, Blossom Tea Room*) and 6 toggleable/purchasable props (*Fairy Lights, Woven Rug, Monstera Plant, Tea Table, Polaroid Shelf, Record Player*).
- **Shared virtual pet crew:** Each kid wears their own outfit, earning snacks and skins via a **both-partner 5-task daily streak** (1 OOTD + 2 hourly clips + 2 feeds; unlocks at 1, 3, 5, 10, 15 days), the **Snack Shop**, and activity milestones, packing a suitcase before your next visit, and napping peacefully when quiet.
- **Visit countdown & Private Memory Map (V2):** Time-zone-accurate countdown to your next visit plus a shared checkable list, alongside an offline stylized world **Memory Map** of encrypted **Visited** and **Dream Spot** pins (zero GPS, manual Open-Meteo city search, curved home-city arc & miles apart).
- **Outfit of the day (OOTD):** One photo each per day, side-by-side view, emoji or short-note reactions, and a private calendar of past outfits with favorites (**Option B:** regular OOTDs delete from the server after 30 days; starred favorites stay encrypted on the server).

## Plushie crew (Step 5)

| Name | Animal | Look |
| --- | --- | --- |
| Rogers | Raccoon | Grey and white |
| Ellie | Pig | Big pink lying-down pig |
| Chubs | Dog | Fluffy cream golden puppy |
| Snowy | Dragon | White dragon with silver spines and wings |
| Miffy | Big bunny | Big white bunny |
| Ella | Elephant | Shaggy taupe elephant |
| Charles | Cat | Sleek black cat with yellow-ringed eyes |
| Pammy | Panda | Small white panda |
| Lanabelle | Small bunny | Small shaggy grey floppy-eared bunny |
| Bows | Turtle | Yellow turtle with green shell |

## Privacy promises

- End-to-end encryption (`AES-GCM-256`) on the iPhone for clips, photos, captions, notes, and voice notes. The server only stores unreadable ciphertext.
- Exactly two accounts paired by a one-time invite code; sign-ups close automatically after pairing.
- Recovery code backup (with checksum) so losing local phone storage doesn't lose access.
- Generic notification text only — never includes captions or messages.
- Zero ads, analytics, location tracking, or third-party trackers.
- No secret keys (`service_role`, `VAPID_PRIVATE_KEY`) ever committed to Git or placed in frontend code.

## Tech stack (all free, no credit card)

- **Web app:** React + TypeScript + Vite (`@supabase/supabase-js`, `qrcode`, `jsqr`), installed to iPhone Home Screen from Safari.
- **Hosting:** Cloudflare Pages connected to this private GitHub repository (`npm run build` → `dist`).
- **Backend:** Supabase Free Plan (email + password auth, database with Row-Level Security, 2-user DB trigger, realtime sync; storage & scheduled Edge Functions in Steps 2–3).

## Local commands

```bash
npm install         # install dependencies
npm run dev         # local dev server
npm run build       # typecheck + production build into dist/
npm run preview     # preview production build locally
npm test            # run all automated tests (crypto, timeline, schedule, visit/OOTD, pet)
npm run test:crypto # run automated E2EE, recovery code & pairing tests
npm run icons       # regenerate Home Screen PNG icons
npm run push:vapid  # generate local VAPID keys for optional APNs test
npm run push:test   # send one remote test push from your Mac
```

## Documentation

- [DESIGN.md](DESIGN.md) — Visual design system ("The Linen Scrapbook" tokens, typography, rules & components)
- [docs/UX_UI_AUDIT.md](docs/UX_UI_AUDIT.md) — Intent (UX) + Impeccable (UI) audit & prioritized polish waves
- [docs/UPKEEP.md](docs/UPKEEP.md) — Plain-English upkeep guide (7-day Supabase restore, free limits, recovery code, push checkup)
- [docs/SETUP.md](docs/SETUP.md) — Cloudflare Pages setup, Supabase Step 1–6 setup, and iPhone test checklists
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Real iPhone metrics, Step 1 schema/RLS, E2EE design, and free-tier budgets
- [docs/PROGRESS.md](docs/PROGRESS.md) — Step-by-step build log and verification status
- [PROJECT.md](PROJECT.md) — Original project brief
