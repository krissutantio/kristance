# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Exactly two paired partners in a long-distance relationship, often across different time zones. There are no public profiles, feeds, social graphs, or discovery surfaces.

## Product Purpose

Help two partners feel quietly present in each other's daily rhythm, care for a shared crew of 10 plushies, and look forward to the next visit. Kristance exists to be a warm, tactile, low-pressure shared daily scrapbook — never a sterile SaaS dashboard, habit tracker, or monitoring tool.

## Positioning

A private, free, zero-tracking iPhone Home-Screen PWA where clips, photos, captions, voice notes, daily questions, doodles, watch ratings, and memory-map pins are end-to-end encrypted (`AES-GCM-256`) on-device before leaving the phone. No ads, no GPS tracking, no analytics, and no App Store subscription.

## Operating Context

- Installed to iPhone Home Screen from Safari (iOS 26+, portrait `max-width: 480px` shell with `env(safe-area-inset-*)` padding).
- Used one-handed in short moments throughout the day: quick work breaks, sleepy late-night check-ins in dim rooms, and offline/airplane replays via encrypted IndexedDB caching.
- Backed by Supabase Free Plan (with 30-day clip/non-favorite expiry and client-side recovery-code backup) and Open-Meteo manual-city weather.

## Capabilities and Constraints

- **Hard security & data boundaries (never alter in UI refactors):** client-side `AES-GCM-256` encryption (`src/lib/crypto.ts`, `src/lib/vault.ts`), QR/invite pairing, recovery codes, Supabase queries/RLS/Realtime/Edge Functions (`supabase/**`, `src/lib/*Api.ts`), and Open-Meteo weather fetching (`src/lib/weather.ts`).
- **4-tab ritual navigation shell:** `Today` (live partner sky postcard, side-by-side Polaroid hourly vlogs, inline Daily Question wax-seal envelope, quick Today's Fit & Doodle shelf) · `Plushies` (10-kid interactive cozy room, Upgrades, Wardrobe, Decor) · `Together` (`Next Visit` countdown & checklist, `Watch & Listen` queue) · `Memories` (`Map` 3D globe & 2D atlas, `Outfits` archive & calendar, `Doodles` sticky-note board, `Journal` Daily Q history), plus top-right **Streak & Cup** stats sheet and **Profile Avatar** settings overlay.
- **4 preserved themes (Light + Dark mode each = 8 palettes):** `Midnight Navy` (default), `Forest Pine`, `Linen & Rose`, and `Blush & Velvet`.

## Brand Commitments

- **Warm Daily Scrapbook aesthetic:** Paper/keepsake depth, Two-Tone Couple Rule (each partner's side carries a gentle distinct tint), and Calm Absence Rule (missed hours say *"busy or asleep"*, neglected plushies nap peacefully, notifications carry generic content-free text only).
- **Typography voice:** Self-hosted `Fraunces` (editorial titles, dates, prompts), `SF Pro Rounded` / system sans (crisp UI & `tabular-nums` metadata), and `Caveat` (handwritten scrapbook captions, whispers, and sticky notes).
- **Inclusive, gender-neutral copy:** Address partners by display name or neutral phrasing rather than hardcoded pronouns; keep everyday screens free of raw developer jargon or SQL filenames.

## Evidence on Hand

- Product brief: `PROJECT.md`
- Overview & commands: `README.md`
- Design system reference: `DESIGN.md`
- Build & feature history: `docs/PROGRESS.md`
- Architecture & budgets: `docs/ARCHITECTURE.md`
- Prior UX/UI audit: `docs/UX_UI_AUDIT.md`

## Product Principles

1. **Warmth over urgency:** Zero guilt streaks, red-dot spam, or surveillance cues; quiet hours and missed moments feel cozy and forgiving.
2. **Intimacy & privacy by default:** Everything personal is encrypted on-device and shared strictly between two paired phones; lock-screen alerts reveal nothing private.
3. **Recognition over clutter:** One honest home per ritual (Today for right now, Plushies for care, Together for plans & hangouts, Memories for keepsakes); settings live behind the profile avatar.
4. **Tactile iOS craft with motion restraint:** Smooth 1:1 gestures, spring settles, and calm idle life — always respecting `prefers-reduced-motion` and never blocking core actions behind slow choreography.

## Accessibility & Inclusion

- Interactive controls maintain at least `44×44px` touch target areas.
- WCAG AA contrast (`>= 4.5:1` normal text, `>= 3:1` large text & UI icons) across all 8 palettes (4 themes × light/dark).
- `16px` minimum font size on form inputs to prevent Safari auto-zoom, while keeping pinch-to-zoom enabled in viewport metadata.
- Full `prefers-reduced-motion` support (reducing continuous loops and spatial motion without hiding state feedback).
- Keyboard-dismissible (`Escape`) and screen-reader-safe dialogs (`role="dialog"`, live regions, no nested buttons inside `role="button"`).
