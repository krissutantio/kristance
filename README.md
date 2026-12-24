# Kristance

A free, private, Home-Screen iPhone web app (PWA) made for two people in a long-distance relationship.

> **Current status:** Step 0 — iPhone Check (testing camera recording, voice notes, and Home Screen notifications on real iOS 26+ hardware before building Step 1).

## Version 1 features

- **Hourly vlogs:** Local waking-hour prompts (with low-key mode and pause), 2–4 second video clips with optional captions, side-by-side daily timeline with neutral *"busy or asleep"* cards for missed hours, sequential daily playback, and emoji or voice-note reactions.
- **Shared virtual pet crew:** Your 10 stuffed animal kids hanging out in one synced cozy room — earning food and outfits from clips and OOTDs, getting a bonus when both post, packing a suitcase before your next visit, and napping peacefully when quiet.
- **Visit countdown:** Time-zone-accurate countdown to your next visit (or a warm prompt to plan one) plus a shared checkable list of things to do together.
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

- End-to-end encryption (`AES-GCM-256`) on the iPhone for clips, photos, captions, notes, and voice notes (wired up in Step 1+).
- Exactly two accounts paired by a one-time invite code; sign-ups close after pairing.
- Generic notification text only — never includes captions or messages.
- Zero ads, analytics, location tracking, or third-party trackers.
- No secret keys ever committed to Git or placed in frontend code.

## Tech stack (all free, no credit card)

- **Web app:** React + TypeScript + Vite (minimal dependencies), installed to iPhone Home Screen from Safari.
- **Hosting:** Cloudflare Pages connected to this private GitHub repository (`npm run build` → `dist`).
- **Backend (Step 1+):** Supabase Free Plan (email + password auth, database with Row-Level Security, realtime sync, encrypted storage, `pg_cron` + Edge Functions for hourly prompts and 30-day cleanup).

## Local commands

```bash
npm install        # install dependencies
npm run dev        # local dev server
npm run build      # typecheck + production build into dist/
npm run preview    # preview production build locally
npm run icons      # regenerate Home Screen PNG icons
npm run push:vapid # generate local VAPID keys for optional Step 0 APNs test
npm run push:test  # send one remote test push from your Mac
```

## Documentation

- [docs/SETUP.md](docs/SETUP.md) — GitHub push, Cloudflare Pages setup, iPhone install, and optional remote push test
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Tech overview, privacy/E2EE boundaries, free-tier limits, and key decisions
- [docs/PROGRESS.md](docs/PROGRESS.md) — Step-by-step build log and verification status
- [PROJECT.md](PROJECT.md) — Original project brief
