# Architecture Overview

This is a living document updated at every step of the build.

## High-level split

| Layer | Service | Plan | Purpose |
| --- | --- | --- | --- |
| Frontend (PWA) | Cloudflare Pages | Free ($0) | Serves static app over HTTPS from private GitHub repo (`main` → `npm run build` → `dist`) |
| Backend | Supabase | Free ($0) | Email + password auth, Postgres + RLS, 2-user cap trigger, realtime sync (encrypted media storage & scheduled Edge Functions coming in Steps 2–3) |

## Verified real-iPhone hardware metrics (Step 0)

Tested on **iPhone (iOS 26.6.1)**, standalone Home Screen PWA:

- **Video (`Balanced 480p`):** 4.0s = **532 KB**, `640×480`, `video/mp4; codecs=avc1.42000a,mp4a.40.2` (easily under our 1 MB target!)
- **Voice note:** 2.7s = **18 KB**, `audio/mp4; codecs=mp4a.40.2`
- **Capabilities:** `MediaRecorder=true`, `Notification=true`, `PushManager=true`, `ShareFiles=true`
- **Push:** Permission granted & local notification confirmed.
- **Saving video note:** iOS Safari/PWAs cannot write directly to the Photos Camera Roll without the iOS Share Sheet (Apple restriction for web apps). Users tap Share Sheet → **Save Video** (and can pin it via *Edit Actions*).

## Native iPhone app shell (permanent UI standard)

Kristance is designed to feel like an iPhone app rather than a scrolling webpage:
- Viewport locked to `100dvh` (`overflow: hidden`, `overscroll-behavior: none`, `position: fixed; inset: 0`) so the outer shell never rubber-bands.
- Fixed frosted-glass **top bar** (respects `env(safe-area-inset-top)`).
- Fixed Instagram-style **5-tab bottom bar** (`Today` · `OOTD` · `Pets` · `Visit` · `You`, respects `env(safe-area-inset-bottom)`).
- Scrolling happens **only inside `.ios-content`** between the top and bottom bars.
- All text inputs use `font-size: 16px` plus `maximum-scale=1` viewport meta so iOS never auto-zooms on focus.

## Step 1 architecture: auth, pairing & E2EE

### Database schema (`supabase/migrations/001_step1_auth_pairing.sql`)
- `public.couples`: Single active couple enforced by unique index `one_active_couple_only`. Stores `partner_a_id`, `partner_b_id`, `status` (`pending` | `paired`), `invite_code_hash` (SHA-256 hex, cleared to `NULL` once paired), `invite_expires_at` (24h), and public `key_fingerprint` (`XXXX-XXXX`).
- `public.profiles`: `id` (`auth.users.id`), `display_name`, `couple_id`, `timezone`.
- `public.encrypted_pings`: Real-time Step 1 E2EE verification notes (`couple_id`, `sender_id`, `ciphertext`, `iv`).
- **Hard 2-user cap:** `trg_enforce_two_user_limit` on `auth.users` blocks any 3rd sign-up or any sign-up once paired.
- **Audited RPCs:** `get_signup_status()`, `create_couple_invite()`, `regenerate_couple_invite()`, `accept_couple_invite()`, `unpair_couple()`, and `delete_my_account()` (all `SECURITY DEFINER` with explicit `SET search_path = public, auth` and `auth.uid()` checks).
- **Row-Level Security:** Every table restricted strictly to authenticated pair members; `encrypted_pings` requires `status = 'paired'`.

### End-to-end encryption (`src/lib/crypto.ts`)
- Pure Web Crypto API (`AES-GCM-256`, 12-byte random IV per encryption) — zero third-party crypto dependencies.
- `encryptText` / `decryptText` for notes/captions (Step 1+) and `encryptBytes` / `decryptBytes` ready for media (Step 2+).
- **Key never touches Supabase:** Only `SHA-256(inviteCode)` and an 8-hex-char public `key_fingerprint` are sent to the server.
- **Long-distance pairing:**
  - QR code (`qrcode` generate, `jsqr` scan over FaceTime or in person).
  - One-time pairing link (`https://.../#pair=<inviteCode>.<keyBase64Url>`) where the `#` fragment is never sent to servers, or raw code pasted inside the Home Screen PWA (important because iOS Safari and Home Screen PWAs have separate `IndexedDB` storage!).
- **Recovery code:** 32-byte key + 2-byte SHA-256 checksum encoded in Crockford Base32 (`KRIS-XXXXX-...`, 55 chars, catches typos immediately).

### Local key vault (`src/lib/vault.ts`)
- Stores the couple key (`couple_keys`), `recoverySaved` flag, and temporary `pending_invite` inside device-local `IndexedDB` (`kristance-vault`).
- `supabase.ts` uses `detectSessionInUrl: false` so URL `#pair=` fragments are never intercepted by Supabase Auth.

## Free-tier budgets & guardrails

- **Cloudflare Pages:** Unlimited static bandwidth, $0, private GitHub repo supported.
- **Supabase Storage (1 GB limit):**
  - Target video clips: **~532 KB** per 4s clip (well under 1 MB).
  - Regular clips and voice notes auto-delete from the server after **30 days** (with save-to-phone first).
  - **OOTD retention (Option B):** Regular OOTDs auto-delete after 30 days; starred favorites remain encrypted on the server (~150 KB each; 100 favorites ≈ 15 MB).
- **Supabase Bandwidth (5 GB/month limit):** Local device caching (Step 2+) prevents repeated downloads when replaying clips or daily vlogs.
- **Inactivity pause:** Supabase Free pauses projects after 7 days with no activity. A plain-English restore guide will be added in Step 6.
