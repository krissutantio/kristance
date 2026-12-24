# Build Progress

| Step | Milestone | Status |
| --- | --- | --- |
| 0 | iPhone PWA Spike (camera, voice note, notifications) | Built — awaiting iPhone confirmation |
| 1 | Sign-in, long-distance pairing & end-to-end encryption | Pending |
| 2 | Recording, uploading & viewing encrypted clips | Pending |
| 3 | Hourly prompts, waking hours & time zones | Pending |
| 4 | Visit countdown, shared list & Outfit of the Day (Option B) | Pending |
| 5 | Shared virtual pet crew (10 stuffed animals) & rewards | Pending |
| 6 | Daily vlog playback, polish & upkeep/restore guide | Pending |

## Locked decisions

- **App name:** Kristance (working title)
- **Devices:** iOS 26+ iPhones, Home Screen PWA from Safari
- **Relationship status:** Already long-distance (Step 1 pairing works over FaceTime QR or `#`-fragment link)
- **Hosting:** Private GitHub repo (`krissutantio/kristance`) + Cloudflare Pages (free) + Supabase (free)
- **OOTD retention:** Option B — regular outfits delete after 30 days; starred favorites stay encrypted on the server (~150 KB each)
- **Sign-in:** Email + password via Supabase Auth
- **Pet crew (10):** Rogers (raccoon), Ellie (pig), Chubs (dog), Snowy (dragon), Miffy (big bunny), Ella (elephant), Charles (cat), Pammy (panda), Lanabelle (small bunny), Bows (turtle)

## Changelog

### 2026-12-23 — Step 0 built
- Scaffolded React + TypeScript + Vite PWA with minimal dependencies (`react`, `react-dom`; dev-only `web-push` for Mac push test scripts).
- Added warm cream/terracotta mobile-first theme tokens and Home Screen PNG icon generator (`180`, `192`, `512`).
- Added Service Worker (`public/sw.js`) supporting `push`, `notificationclick`, and 5-second lock-screen test alerts.
- Built 4 Step 0 test cards: Video Clip Check (3 presets, front/back flip, 2–4s auto-stop, real size/dimension readout, save to iPhone), Voice Note Check (up to 15s), Notification Check (local + optional remote Apple APNs), and Diagnostics Summary with one-tap Copy Test Report.
- Wrote `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.
