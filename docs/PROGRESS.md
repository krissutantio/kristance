# Build Progress

| Step | Milestone | Status |
| --- | --- | --- |
| 0 | iPhone PWA Spike (camera, voice note, notifications) | Confirmed on iPhone (iOS 26.6.1) |
| 1 | Sign-in, long-distance pairing & end-to-end encryption | Built — awaiting Supabase setup & two-iPhone confirmation |
| 2 | Recording, uploading & viewing encrypted clips | Pending |
| 3 | Hourly prompts, waking hours & time zones | Pending |
| 4 | Visit countdown, shared list & Outfit of the Day (Option B) | Pending |
| 5 | Shared virtual pet crew (10 stuffed animals) & rewards | Pending |
| 6 | Daily vlog playback, polish & upkeep/restore guide | Pending |

## Locked decisions

- **App name:** Kristance (working title)
- **Devices:** iOS 26+ iPhones, Home Screen PWA from Safari
- **Video preset:** `Balanced (480p)` confirmed at **532 KB** for 4.0s (`640×480`, `video/mp4`)
- **Voice note:** Confirmed at **18 KB** for 2.7s (`audio/mp4`)
- **Relationship status:** Already long-distance (pairing works over FaceTime QR or pasted link/code inside Home Screen app)
- **Hosting:** Private GitHub repo (`krissutantio/kristance`) + Cloudflare Pages (free) + Supabase (free)
- **OOTD retention:** Option B — regular outfits delete after 30 days; starred favorites stay encrypted on the server (~150 KB each)
- **Sign-in:** Email + password via Supabase Auth (with Confirm email OFF + 2-user DB trigger lock)
- **Pet crew (10):** Rogers (raccoon), Ellie (pig), Chubs (dog), Snowy (dragon), Miffy (big bunny), Ella (elephant), Charles (cat), Pammy (panda), Lanabelle (small bunny), Bows (turtle)

## Changelog

### 2026-12-23 — Step 1 built
- Added `@supabase/supabase-js`, `qrcode`, and `jsqr` (plus `@types/qrcode`).
- Wrote `supabase/migrations/001_step1_auth_pairing.sql`: `couples`, `profiles`, `encrypted_pings`, hard 2-user trigger on `auth.users`, audited RPC functions, RLS policies, and Realtime publication.
- Built `src/lib/crypto.ts` (Web Crypto `AES-GCM-256`, key fingerprint, Crockford Base32 recovery code with SHA-256 checksum, pairing URL/code parser) and `src/lib/vault.ts` (IndexedDB key storage).
- Built `AuthScreen`, `PairingScreen` (QR generate + FaceTime/camera scan + paste code/link), `QrScannerModal`, `RecoveryRestoreScreen`, `HomeScreen` (recovery reminder + real-time encrypted hello check with "Server view" ciphertext inspector), `SettingsScreen` (reveal recovery code, hardware check link, sign out with optional key wipe, unpair, delete account), `SetupMissingCard`, and kept Step 0 inside `HardwareCheckScreen`.
- Added `scripts/test-crypto.mjs` (`npm run test:crypto`).
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-23 — Step 0 confirmed on iPhone
- Verified standalone PWA on iOS 26.6.1: `Balanced (480p)` 4.0s clip = `532 KB` (`640×480` MP4), voice note 2.7s = `18 KB` (`audio/mp4`), push permission granted, local alerts working.
- Clarified iOS Photos restriction: PWAs use the Share Sheet → **Save Video** rather than silent Camera Roll writes.
