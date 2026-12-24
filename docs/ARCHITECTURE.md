# Architecture Overview

This is a living document updated at every step of the build.

## High-level split

| Layer | Service | Plan | Purpose |
| --- | --- | --- | --- |
| Frontend (PWA) | Cloudflare Pages | Free ($0) | Serves static app over HTTPS from private GitHub repo (`main` → `npm run build` → `dist`) |
| Backend (Step 1+) | Supabase | Free ($0) | Email + password auth, Postgres + RLS, realtime sync, encrypted object storage, scheduled Edge Functions |

## Privacy & end-to-end encryption (planned for Step 1+)

- **Encrypted on-device before upload:** Video clips, OOTD photos, captions, voice notes, reaction notes, and shared checklist items using native Web Crypto (`AES-GCM-256`).
- **Pairing (long-distance friendly):** Because both people are already apart, Step 1 will support both:
  1. Scanning the one-time pairing QR code (e.g., over FaceTime or in person), and
  2. Pasting a one-time pairing link where the encryption key lives only inside the URL fragment (`#...`), which browsers never send to servers.
- **Recovery code:** Users back up a recovery code so losing local iOS storage does not permanently lose access to encrypted content.
- **Server-visible metadata (minimal):** Account IDs, upload timestamps (for hourly slots and 30-day cleanup), file sizes, favorite flag for OOTDs, waking hours + time zones, and Web Push subscription tokens.
- **Strict access control:** Hard 2-user cap, sign-ups closed after pairing, Supabase Row-Level Security on every table and storage bucket.
- **Notifications:** Always generic text — never include captions, notes, or private content.

## Free-tier budgets & guardrails

- **Cloudflare Pages:** Unlimited static bandwidth, $0, private GitHub repo supported.
- **Supabase Storage (1 GB limit):**
  - Target video clips: **under ~1 MB** each (2–4s, exact preset chosen after Step 0 real-iPhone measurements).
  - Regular clips and voice notes auto-delete from the server after **30 days** (with save-to-phone first).
  - **OOTD retention (Option B):** Regular OOTDs auto-delete after 30 days; starred favorites remain encrypted on the server (compressed to ~150 KB each, so 100 favorites ≈ 15 MB).
- **Supabase Bandwidth (5 GB/month limit):**
  - Local device caching (Step 2+) prevents repeated downloads when replaying clips or daily vlogs.
- **Inactivity pause:** Supabase Free pauses projects after 7 days with no activity. A plain-English restore guide will be added in Step 6 (and active daily use keeps it awake).

## Step 0 architecture

Step 0 intentionally has **zero backend calls and zero uploads**:

- `public/manifest.webmanifest` — Standalone portrait PWA manifest for iOS Home Screen.
- `public/sw.js` — Service worker handling `push`, `notificationclick`, and delayed local lock-screen test messages (`LOCAL_TEST_NOTIFICATION`).
- `scripts/generate-icons.py` — Stdlib-only Python generator producing `180x180`, `192x192`, and `512x512` PNG icons.
- `scripts/generate-vapid.mjs` & `scripts/send-test-push.mjs` — Local Mac-only helpers using `web-push` (`devDependencies`) to test real Apple APNs pushes without placing secrets in Git or frontend bundles.
- `src/lib/pwa.ts` — Standalone detection, iOS detection, service worker registration, capability summary.
- `src/lib/media.ts` — Video presets (`Compact 360p`, `Balanced 480p`, `Crisp 720p`), MIME selection, byte formatting, and iOS Share Sheet saving.
- `src/lib/push.ts` — Permission request, local immediate/delayed alerts, and `PushManager` subscription.
- `src/components/*` — `VideoTestCard`, `AudioTestCard`, `PushTestCard`, and `DiagnosticsCard`.
