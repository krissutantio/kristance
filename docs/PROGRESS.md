# Build Progress

| Step | Milestone | Status |
| --- | --- | --- |
| 0 | iPhone PWA Spike (camera, voice note, notifications) | Confirmed on iPhone (iOS 26.6.1) |
| 1 | Sign-in, long-distance pairing & end-to-end encryption | Confirmed on both iPhones |
| 2 | Recording, uploading & viewing encrypted clips | Confirmed upload/persistence/cache on iPhone (awaiting partner check) |
| 3 | Hourly prompts, waking hours & time zones | Confirmed on iPhone (real APNs push + non-selectable tiles verified) |
| 4 | Visit countdown, shared list & Outfit of the Day (Option B) | Confirmed OOTD/Calendar/Favorites on iPhone (Save button moved up) |
| 5 | Shared virtual pet crew (10 stuffed animals) & rewards | Confirmed plushie room on iPhone (post-v1: richer interactivity) |
| 6 | Daily vlog playback, polish & upkeep/restore guide | Built — awaiting final v1 iPhone confirmation |

## Locked decisions

- **App name:** Kristance (working title)
- **Devices:** iOS 26+ iPhones, Home Screen PWA from Safari
- **Video preset:** `Balanced (480p)` confirmed at **532 KB** for 4.0s (`640×480`, `video/mp4`)
- **Voice note:** Confirmed at **18 KB** for 2.7s (`audio/mp4`)
- **Relationship status:** Already long-distance (pairing works over FaceTime QR or pasted link/code inside Home Screen app)
- **Hosting:** Private GitHub repo (`krissutantio/kristance`) + Cloudflare Pages (free) + Supabase (free)
- **OOTD retention:** Option B — regular outfits delete after 30 days; starred favorites stay encrypted on the server (~150 KB each)
- **Sign-in:** Email + password via Supabase Auth (with Confirm email OFF + 2-user DB trigger lock)
- **UI shell:** Native iPhone app layout — locked `100dvh` viewport, fixed frosted top bar, fixed 5-tab bottom bar (`Today · OOTD · Pets · Visit · You`), inner-only scrolling, no webpage bounce or input zoom
- **Pet crew (10):** Rogers (raccoon), Ellie (pig), Chubs (dog), Snowy (dragon), Miffy (big bunny), Ella (elephant), Charles (cat), Pammy (panda), Lanabelle (small bunny), Bows (turtle)

## Version 1 Definition of Done (from PROJECT.md)

- [x] Two iPhones can pair and see each other's clips/hellos within a minute on a normal connection. *(Step 1 confirmed on both phones; Step 2 partner check when awake.)*
- [x] Prompts arrive only during each person's chosen hours. *(Step 3 confirmed with real Apple APNs push + hourly cron job #2.)*
- [x] Pet and countdown stay in sync on both phones. *(Realtime subscriptions active on `pet_state` and `couples`.)*
- [x] Nobody outside the pair can access any content. *(Hard 2-user DB trigger, strict paired-couple RLS, `AES-GCM-256` E2EE, private `couple-media` ciphertext bucket.)*

## Post-v1 wishlist (do not build until requested)

- Roadmap order (user-requested): **Idea #4 Memory Map ✅** → **Multi-level tummy meter ✅** → **Idea #3 Shared Watch/Listen Queue ✅** → **Per-Partner Interaction Counter & Weekly Competition ✅** → **Keepsake Visit Video ✅** → **Open-When Capsules ✅**.

## Changelog

### 2026-12-31 — Wave I: Living Atmosphere, Resume Resilience, Flattened Chrome, Open-When Capsules & Keepsake Visit Video *(18/18 test suites)*
- **Living Time-of-Day Shell Atmosphere (`src/lib/theme.ts`, `src/App.tsx`, `src/styles/app.css`):** Added `getTimeOfDayAtmosphere()` (`morning` / `day` / `golden` / `night`) attached via `data-tod` on `.ios-app`, subtly tinting a radial wash inside `.ios-app::before` strictly below `.ios-topbar` (preserves solid `#ios-statusbar-probe` on iOS 26, respects all 8 palettes and `prefers-reduced-motion`).
- **Resume Resilience (`src/lib/useResumeRefresh.ts`):** Created debounced `visibilitychange` + `online` re-fetch hook wired across `OotdScreen`, `PetsScreen`, `WatchQueuePanel`, and `MemoryMapPanel`, plus `online` recovery listeners on `VisitScreen` and `MemoriesScreen`.
- **Flattened Chrome (`OotdScreen.tsx`, `MemoryMapPanel.tsx`, `WatchQueuePanel.tsx`):** Replaced nested stacked `<GlidingTabs>` bars with compact `.memories-filter-pills` toggles inline with headers and section bars so keepsakes sit higher and feel cleaner.
- **Open-When Capsules (`src/lib/capsules.ts`, `src/lib/capsulesApi.ts`, `src/components/CapsulesPanel.tsx`, `scripts/test-capsules.mjs`):** Zero-SQL-migration E2EE wax-sealed letters & optional keepsake photos stored inside existing, never-pruned `public.encrypted_pings`, synced opened badges in `pet_state.plushie_outfits._opened_capsules`, optional time-lock countdowns, `'capsule'` whitelisted push event (`promptSchedule.ts`, `kristance-scheduler/index.ts`), and mounted as the 3rd sub-tab on **Together → Capsules**.
- **Keepsake Visit Video (`src/lib/keepsakeReel.ts`, `src/components/KeepsakeReelModal.tsx`, `src/lib/clipsApi.ts`, `scripts/test-keepsake-reel.mjs`):** 100% client-side E2EE highlight reel builder launched from **Together → Next Visit** and **Memories → Journal**. Supports date-range presets (`7d` / `14d` / `30d` / `Custom`), toggleable clip selection (up to 30 clips), live **Preview Reel** playback with Polaroid title card, and **Save Video** canvas + `MediaRecorder` stitching exported via `saveBlobToDevice()`.

### 2026-12-31 — Wave H: Living Plushie Ecosystem, Smart Objects, Room Footprints & Dressed Stickers
- **Smart Objects, 10 Personalities & Off-Screen Continuity (`src/lib/plushieRoom.ts`, `PlushieRoomScene.tsx`, `PetsScreen.tsx`):** Gave all 10 kids distinct personalities, roam speeds, and favorite active decor props; added smart drop zones for `beanbag`, `floor_pillows`, and `mini_fireplace`; added neighbor greetings when walking near another kid; added live Open-Meteo rain/snow outside the window; added contextual dialogue (visit countdown, hungry prompt, outfit compliment, weather); and added dismissible *"While you were away"* micro-stories.
- **Synced Room Placements & Rolling Footprints (`petLogic.ts`, `petApi.ts`, `PetsScreen.tsx`):** Dragging a plushie now syncs its spot across both phones for 6 hours via `pet_state.plushie_outfits._room_spots` (**zero SQL migrations**), and room actions record into a collapsible rolling **Room Footprints** feed (`_room_log`).
- **Tactile Care & Cozy Cup Trophy (`PlushieRoomScene.tsx`, `PetsScreen.tsx`):** Added rub-to-cuddle stroking in Close-Up, subtle hungry/zoomies animations, and a tappable golden **Cozy Cup** trophy sitting on the windowsill showing the live weekly leader.
- **Connected Cameos & All 10 Dressed Clip Stickers (`PlushieCameo.tsx`, `reactions.ts`, `ClipViewerModal.tsx`, `MomentDeck.tsx`):** `PlushieCameo` now reflects live room mood & hunger and awards real batched hearts/cuddles (+ weekly stats) on tap. Expanded clip sticker reactions from `6 → 10` kids and rendered every sticker in its equipped outfit from `pet_state`.

### 2026-12-30 — Wave G: Live Presence, 1-Tap Heart Wave, Synced Watch Pick, Authorship Footprints & Reactions
- **Live Presence & Broadcast (`src/lib/presence.ts`, `src/lib/useCouplePresence.ts`, `App.tsx`, `BottomTabBar.tsx`, `scripts/test-presence.mjs`):** Added Supabase Free Plan Realtime Presence + Broadcast (zero SQL migrations, \$0 cost) showing a breathing sage pill when your partner is online, a live tab indicator dot on `BottomTabBar`, and ephemeral floating Heart Wave / Poke banners with heartbeat audio (falling back to a rate-limited `quick_nudge` push if offline).
- **1-Tap Warmth & Dynamic Visit Emphasis (`PartnerPulseStrip.tsx`, `TodayScreen.tsx`):** Separated the atmospheric pulse card into a clickable check-in surface + dedicated **1-tap Heart Wave** button on the right, added a live `Here now / In Plushies` pill, and added a tappable Boarding Pass banner chip on `Today` when reunion is `<= 3` days away.
- **Synced Tonight's Pick & Authorship Footprints (`petLogic.ts`, `petApi.ts`, `WatchQueuePanel.tsx`, `VisitScreen.tsx`, `MemoryMapPanel.tsx`):** Synced Watch Queue's spun `"Tonight's Pick"` inside `pet_state.plushie_outfits._watch_pick` across both phones with Realtime + `watch_pick` push and `Spun by ...` label. Surfaced `Added by / Checked off by` on Visit Checklist rows and `Pinned by` on Memory Map spotlights.
- **Closed Dead-End Loops (100% E2EE & RLS-safe):** Added emoji reactions on unsealed **Daily Question** replies (`dailyQuestion.ts` / `dailyQuestionApi.ts` / `DailyQuestionSheetModal.tsx` / `MemoriesScreen.tsx`, stored inside your own row), reactions + **"Doodle Back"** layer loading on the **Doodle Board** (`doodle.ts` / `doodleApi.ts` / `DoodleSheetModal.tsx`), and reactions on **Memory Map** pins (`memoryMap.ts` / `MemoryMapPanel.tsx`).

### 2026-12-30 — Automatic Global Timezone Cohesion (Anywhere on Earth)
- **Symmetric Midpoint Couple-Day Engine (`src/lib/timeline.ts`, `src/lib/useLiveTodayDate.ts`):** Added DST-aware `getTimezoneOffsetMinutes()`, shortest-arc symmetric `computeCoupleMidpointOffsetMinutes()`, `getCoupleSharedDate()`, `getCoupleSharedDayUtcBounds()` (rolls cleanly at **3:00 AM midpoint** so late nights stay in today and 12h/Pacific pairs share one uninterrupted couple day), `formatTimezoneDelta()`, `formatClipTimestampForViewer()`, `inferCityFromTimezone()`, `useLiveDeviceTimezone()`, and `useLiveCoupleDate()`.
- **Instant Travel Auto-Sync & Zero-GPS City Hint (`App.tsx`, `WeatherCityCard.tsx`):** Automatically updates `profiles.timezone` whenever the phone lands in a new timezone (without restarting the app), stops manual city searches from fighting live clock sync, and offers a 1-tap weather city suggestion when the live timezone jumps `> 2.5h` from the saved weather city.
- **Cohesive Cross-Zone UI Everywhere (`PartnerPulseStrip`, `PulseSheetModal`, `MomentDeck`, `ClipViewerModal`, `TodayScreen`, `OotdScreen`, `PetsScreen`, `StatsSheetModal`, `MemoriesScreen`, `VisitScreen`, `PlushieCameo`, `petApi.ts`):**
  - Partner Pulse & sheet show weekday prefix across midnight (`Tue 8:23 PM`) + live time-gap chip (`12h behind` / `Same time zone`).
  - Hour badges & Story viewer show dual clocks with weekday prefixes when different calendar days, removing conflicting hour titles.
  - Empty Polaroids check each partner's real waking window (`asleep · 3 AM EST` with sleeping plushie vs. `waiting / no clip` with awake plushie).
  - OOTD, Daily Question, Streaks, Both-Posted Bonus, and Daily Treat Basket all key on the symmetric couple day so both partners always see the exact same prompts and fits side-by-side.
  - Visit boarding pass collapses duplicate clocks into one centered `Local time` when you're finally in the same timezone!

### 2026-12-30 — Wave F: Living World Fixes, Warm Privacy-Safe Pushes, 12-Hour Coherence & Sensory Life
- **Broken File Pickers & Shelf Polaroid Upload (`PetsScreen.tsx`, `MemoryMapPanel.tsx`, `TodayScreen.tsx`, `OotdScreen.tsx`, `app.css`):** Moved the Shelf Polaroid `<input type="file">` out of the conditional `Decor` sub-tab so `"Choose Different Photo"` works from any tab; switched hidden/display-none file inputs to `.sr-only-file-input`; reset `.value = ''` on pick/replace; revoked leaked blob URLs in `MemoryMapPanel`; and surfaced upload errors inside the Shelf Polaroid sheet.
- **Warm Expressive, E2EE-Safe Pushes & Check-In Notes (`kristance-scheduler/index.ts`, `sw.js`, `promptSchedule.ts`, `pushApi.ts`, `pulseApi.ts`, `PulseSheetModal.tsx`):** Upgraded partner pushes to warm whitelisted preset wording (e.g. `"Tiff is missing you ♥"`, `"Tiff sent hugs back ♥"`) while keeping all user text, notes, captions, doodles, and media strictly `AES-GCM-256` encrypted. Separated reaction tags + added `renotify: true` + timestamped tags for check-ins/doodles/nudges; decoupled `prompts_paused` from partner activity alerts (quiet hours still respected); lowered check-in push cooldown to 5 min; and exposed an optional encrypted custom note input on Gentle Check-Ins.
- **12-Hour Timezone Coherence & Zero-Guilt Streaks (`timeline.ts`, `pulse.ts`, `petLogic.ts`, `petApi.ts`, `TodayScreen.tsx`, `OotdScreen.tsx`, `DatePickerModal.tsx`, `DailyQuestionSheetModal.tsx`, `MemoriesScreen.tsx`, `StatsSheetModal.tsx`):** Added canonical `getSharedCoupleDate()` / `getSharedDayUtcBounds()` (UTC day, zero schema changes) for Daily Question, Daily Tasks/Streak, Both-Posted bonus, and Daily Treat Basket; raised check-in freshness from `4h → 14h`; added a soft **1-day grace cushion** to couple streaks; added live `ootd_posts` Realtime & cross-midnight OOTD visibility on `TodayScreen` plus `maxDate` unlock in `OotdScreen`/`DatePickerModal`.
- **Tactile Sensory Life & Motion Fixes (`cozyAudio.ts`, `confetti.ts`, `app.css`, `App.tsx`):** Added iOS PWA first-touch silent audio unlock + 4 procedural sounds (`playCozyHeartbeat`, `playCozyShutter`, `playCozyPaperFlip`, `playCozySparkle`) wired into `PulseSheetModal`, `TodayScreen`, `OotdScreen`, `ClipRecorderModal`, `OotdComposerModal`, and throttled cuddle taps in `PetsScreen`; theme-aware confetti reading CSS variables; defined the missing `@keyframes shimmerSlide` so skeleton loaders actually shimmer; and smoothed primary tab lift transitions in `App.tsx`.
- **Hidden Bugs Fixed:** Isolated single-kid feed munch animation (`PetsScreen` / `PlushieRoomScene`), flushed pending weekly cuddles on tab leave/purchase, fixed late-evening US flight Refresh date to prefer `departLocal`, synced `visit_todos` offline cache + resume re-fetch + `visit_update` push (`VisitScreen`), decoded `filteredDoodles` + added Realtime in `MemoriesScreen`, opened Journal's `"Answer to unseal"` on the exact `dateStr` with a real reward toast, and persisted `"Pause all prompts"` toggle immediately with timezone-aware `computeTomorrowWakeIso` (`PromptSettingsCard`).
- **Roadmap:** Saved **Waves F–I** in `docs/IDEA_BANK.md`.

### 2026-12-30 — Play All Back-Tap Fix, Live Travel Timezone Sync & Single-Line Currency Header
- **Play All Go-Back Reliability (`ClipViewerModal.tsx`):** Removed the left-edge tap dead zone, widened the left go-back tap area to `35%`, raised hold-to-pause to `260ms`, ignored `<12px` drag jitter, allowed prev/next taps while clips are loading, and restarted playback cleanly when tapping back on clip 1.
- **Live Travel Timezone Sync (`App.tsx`, `TodayScreen.tsx`, `pulseApi.ts`, `WeatherCityCard.tsx`):** Auto-syncs `profiles.timezone` to the iPhone's live IANA timezone on launch and foreground resume (plus updates timezone when picking a city in Weather & City), and prefers live device timezone for `myTz` so the time under clips always shows your current local time & zone alongside your partner's.
- **Single-Line Plushie Currency Header (`PetsScreen.tsx`, `app.css`):** Removed the extra passive rate suffix from the top-left Hearts pill and locked `.currency-pills` / `.pet-stage-header` to `flex-wrap: nowrap` so Hearts and Cookies stay on one steady line regardless of decimals.

### 2026-12-25 — Dual-Currency Mega Wardrobe, Decor & Room Themes Expansion
- **14 New Heart-Unlockable Outfits (`src/lib/petLogic.ts`, `PlushieArt.tsx`, `PetsScreen.tsx`):** Expanded `PET_OUTFITS` from 12 → **26** outfits (*Tiny Sprout, Cozy Bandana, Round Specs, Oversized Bow, Heart Shades, Fluffy Earmuffs, Frog Hat, Cat-Ear Beanie, Sailor Collar, Boba Cup, Cowboy Hat, Straw Sun Hat, Wizard Hat, Golden Halo*), priced from `45 ❤️` up to `7,500 ❤️` so cuddling and the Music Box unlock endless cosmetics without spending Snacks.
- **3 New Room Themes & 8 New Props (`PlushieRoomScene.tsx`, `PlushieGroupPhotoModal.tsx`):** Expanded to **7 themes** (*Midnight Observatory, Rainy Day Cabin* with diagonal window rain streaks, *Picnic Meadow*) and **14 props** (*Linen Curtains, Pennant Garland, Hanging Ivy, Moon Wall Lamp, Throw Pillows, Cookie Jar, Cozy Beanbag, Cozy Stove* with flickering hearth flame), arranged overlap-free and included in 10-Kid Group Photos.
- **Dual-Currency Shop (`src/lib/petApi.ts`, `PetsScreen.tsx`, `scripts/test-pet.mjs`):** Updated `computeShopPurchase` / `computeThemePurchase` / `computeDecorPurchase` to support `'hearts' | 'snacks'` cleanly (**zero SQL migrations**), folding any pending tap hearts before purchase. Added unit tests covering Heart-only deduction.

### 2026-12-25 — Centered Tea Table & Custom E2EE Shelf Polaroid
- **Centered Tea Table (`PlushieRoomScene.tsx`, `PlushieGroupPhotoModal.tsx`):** Moved the Tea Table inside the room SVG centered squarely on the oval Cozy Rug (`cx=180, cy=228`) in both the live room and 10-Kid Group Photo.
- **Custom Shelf Polaroid (`src/lib/petLogic.ts`, `src/lib/petApi.ts`, `PetsScreen.tsx`, `PlushieRoomScene.tsx`, `PlushieGroupPhotoModal.tsx`):** Upload, swap, tap-to-view, and remove your own encrypted (`AES-GCM-256`) photo right inside the Polaroid Shelf frame — synced across both phones via `pet_state.plushie_outfits._shelf_polaroid` (**zero SQL migrations**) and included in exported 10-Kid Group Photo Polaroids.

### 2026-12-25 — Wave D: Plushie Drag-and-Drop, Polaroid Group Photo, Cozy Physics & Trophy Celebration
- **Drag-and-Drop Plushies (`src/lib/plushieRoom.ts`, `PlushieRoomScene.tsx`):** Pick up any of the 10 kids in `All 10` view and drop them on the window seat, couch, cozy rug, or floor with a live drop-zone hint pill, zone-snapped landing bounce, cozy reaction quip, and 22s stay-put timer (tap-vs-drag threshold keeps quick cuddles snappy).
- **Cozy Physics, Sleep Masks & Countdown Dialogue (`PlushieArt.tsx`, `PlushieRoomScene.tsx`):** Added squish-and-stretch cuddle bounce, cookie-munch animation with floating crumb sparkle, pastel-indigo sleep masks with tiny crescent moons during naps, and visit-countdown speech bubbles referencing your partner's name and real days left.
- **10-Kid Group Photo Polaroid (`src/lib/plushiePolaroid.ts`, `PlushieGroupPhotoModal.tsx`, `PetsScreen.tsx`):** Added a 1-tap camera button in the room header opening a Polaroid preview with all 10 kids in their current outfits & room theme, editable `Caveat` caption, and `1080×1260` PNG export via `saveBlobToDevice`.
- **Weekly Cozy Cup Trophy Celebration (`WeeklyCompetitionCard.tsx`):** Added a floating golden crown beside the current leader and a last-week champion banner with once-per-week confetti/chime reveal + **Cheer** button.
- **Tests (`scripts/test-plushie-room.mjs`):** Added unit tests for drop-zone snapping, zone quips, countdown dialogue gating, and unique 10-kid group photo slots.

### 2026-12-25 — E2EE Boarding-Pass Flight Details & Private Edge Function Lookup
- **E2EE Flight Metadata (`src/lib/flightDetails.ts`, `src/lib/visitApi.ts`, `VisitScreen.tsx`):** Stores optional flight details (flight #, airline, airport codes overriding home cities, local dep/arr times, terminals, gates, live status) inside the existing encrypted `couples.visit_title_ciphertext` field (legacy plain titles stay backwards-compatible, **zero SQL migrations**).
- **Private Flight Auto-Pull (`supabase/functions/kristance-scheduler/index.ts`):** Added JWT-protected `flight_lookup` action supporting `AERODATABOX_APIMARKET_KEY` (recommended — free, no credit card, future scheduled dates), `AERODATABOX_RAPIDAPI_KEY`, and `AVIATIONSTACK_API_KEY` (free 100/mo, no credit card). Sends only the public flight # + travel date; never exposes API keys to the browser.
- **Boarding Pass UI (`VisitScreen.tsx`, `src/styles/app.css`):** Route strip upgrades to flight airports when set, adds a flight status/time/gate strip with 1-tap **Refresh** and **Live** status link, and includes an inline **Pull Flight** + manual fallback editor.
- **Docs & Tests (`docs/SETUP.md`, `scripts/test-flight-details.mjs`):** Documented 2-step secret setup and added unit tests covering flight normalization, metadata round-trip, airport local time formatting, and provider response mapping.

### 2026-12-25 — App-Wide Zoom Lock, Camera Pinch/Preset Zoom & Smooth Slot-Machine Reel
- **App Viewport Zoom Lock (`index.html`, `src/lib/preventAppZoom.ts`, `src/styles/app.css`, `src/main.tsx`):** Locked down pinch-to-zoom, trackpad Ctrl+wheel zoom, and double-tap-to-zoom across the iOS PWA shell (`maximum-scale=1, user-scalable=no`, `touch-action: manipulation`, and `gesture*` / multi-touch `touchmove` guards) while keeping double-tap-to-heart and map/globe/doodle gestures working.
- **Camera Zoom (`src/lib/cameraZoom.ts`, `ClipRecorderModal.tsx`, `IosSheet.tsx`):** Added smooth 2-finger pinch-to-zoom and iPhone-style preset pills (`0.5×`/`1×`/`2×`/`3×` based on lens capabilities) with real hardware zoom when Safari exposes it and live digital crop fallback (baked into recorded MP4s, even mid-recording). Guarded `IosSheet` edge-swipe so 2-finger pinches never fight sheet dismissal.
- **Smooth Watch Queue Reel (`WatchQueuePanel.tsx`, `src/styles/app.css`):** Replaced discrete `AnimatePresence` swaps with a continuous GPU-translated 3-row wheel, edge fade mask, and frame-synced audio ticks.
- **Tests (`scripts/test-camera-zoom.mjs`):** Added unit tests for hardware/digital zoom bounds, pinch scaling, presets, labels, and centered crop rects.

### 2026-12-25 — Wave C: Polaroid OOTDs, Boarding-Pass Route Strip & Watch Queue Spin Reel
- **Polaroid OOTD Cards, Developing Fade & Fit Tags (`OotdScreen.tsx`, `OotdViewerModal.tsx`):** Framed daily & favorite outfits in `--paper-chin` Polaroid cards with subtle organic tilt (`-1.1° / +1.1°`), `Caveat` handwritten captions on the bottom chin, gentle blur-to-crisp developing reveal on decrypt, and couple fit tags (*"Obsessed"*, *"Stealing that hoodie"*, *"10/10 fit"*). Preserved the 2-tab `Daily | Favorites` layout and shared swipe-down `<DatePickerModal>` per `DESIGN.md`.
- **Boarding-Pass Ticket Upgrade (`VisitScreen.tsx`, `src/lib/visitOotd.ts`):** Layered airport/city route strip (`deriveCityCode`, e.g., `LAX ✈ NYC`), Haversine `mi apart` readout (using manual weather cities, zero GPS), gliding flight progress bar (`computeVisitProgress`), and semicircular notched ticket divider onto the existing `.hero-ticket` card.
- **Watch Queue Slot-Machine Reel & Pinned Pick (`WatchQueuePanel.tsx`):** Upgraded **Pick for us** / **Spin Again** with a decelerating 8-step animated reel + cozy audio ticks (instant under `prefers-reduced-motion`), confetti reveal, and daily `localStorage` persistence so **Tonight's Pick** stays pinned across tab switches.
- **Synced with 4-Tab UI Refactor (`dab71b0`–`4542424`):** All Wave C UI uses 8-palette semantic tokens (`--paper-chin`, `--paper-edge`, `--shadow-polaroid`, `--bg`), 3-voice scrapbook typography, and strict reduced-motion guards.
- **Tests (`scripts/test-visit-ootd.mjs`):** Added unit tests for `deriveCityCode` and `computeVisitProgress`.

### 2026-12-25 — 4-Tab Ritual Shell & UI Refactor (`dab71b0`–`4542424`)
- Refactored app shell into 4 ritual tabs (**Today · Plushies · Together · Memories**) with top-right **Stats** and **Profile** avatar sheets, documented in `PRODUCT.md` and `DESIGN.md`.
- Upgraded **Today** Polaroid spread, **Plushies** GPU roaming/breathing, **Together** `.hero-ticket` countdown & spring checklist, **Memories** interactive 3D globe pins (`Map | Outfits | Doodles | Journal`), mirrored selfie saves, and 8-palette WCAG AA contrast cleanup.

### 2026-12-25 — Slim Top Bar, Dedicated Stats Sheet, Centered Toasts, Plushie Cameos & Editorial OOTD Lightbox
- **Centered floating toasts (`src/styles/app.css`, `DoodleSheetModal.tsx`, `OotdViewerModal.tsx`):** Wrapped `.sheet-toast-pill` inside a full-width flex container (`.sheet-toast-wrap`) so Framer Motion entrance/exit transforms never shift the toast off-center.
- **Slim single-row top bar & dedicated Couple Stats sheet (`App.tsx`, `StatsSheetModal.tsx`, `SettingsScreen.tsx`, `PetsScreen.tsx`):** Flattened `.ios-topbar` to a slim borderless single-row header with a compact **Stats** trophy pill (removing the subtitle line and E2EE Key pill from Today; Key ID remains inside `You`). Moved **Weekly Cozy Cup** + **Both-Partner Daily Streak** into `StatsSheetModal` (also reachable under **You → Couple Stats & Streak**), streamlining `Pets` to a clean 3-tab switcher (`Upgrades | Wardrobe | Decor`).
- **Pets copy & nameplate cleanup (`PetsScreen.tsx`, `PlushieRoomScene.tsx`):** Removed `+1 bar` and `(x→y/3)` from the Feed button, removed species and `x/10` from the Close-Up nameplate (name + tummy meter only), and removed the trailing `×` after total Cuddles.
- **Interactive Plushie Cameos (`PlushieCameo.tsx`, `MomentDeck.tsx`, `OotdScreen.tsx`, `VisitScreen.tsx`, `SettingsScreen.tsx`):** Scattered live, outfit-synced cameos of all 10 kids across empty Today slots, OOTD, Visit Countdown, and `You`. Tapping makes them hop, pop hearts, share a contextual quip, and rotate to another kid every 4 taps.
- **Revamped Editorial OOTD Lightbox (`OotdViewerModal.tsx`):** Upgraded to a full-screen dark viewer with pull-down + left-edge swipe-back, double-tap floating hearts, top Star / `⋯` Save & Delete / `X`, **Reactions & Notes** drawer, and bottom IG-style compliment & quick-note dock.

### 2026-12-25 — iOS Status Bar Probe, Today Calendar Picker, Floating Toasts & Consistent Pets Icons
- **Fixed persistent `#0b1324` iOS status bar (`index.html`, `public/manifest.webmanifest`, `src/lib/theme.ts`, `src/styles/app.css`):** Removed hardcoded `background_color: "#0b1324"` from the manifest and removed the static `<meta name="theme-color">` tag completely so iOS 26 standalone PWAs switch to live DOM background sampling, driven by a theme-synced `#ios-statusbar-probe` strip along the top safe area.
- **Clickable Calendar Date Picker on Today (`DatePickerModal.tsx`, `TodayScreen.tsx`):** Tapping the date label opens a swipe-down month calendar showing dots on every day with recorded moments (offline-cached per month), disabled future dates, and a quick **Today** jump button.
- **Non-Shifting Floating Toasts (`DoodleSheetModal.tsx`, `OotdViewerModal.tsx`, `PetsScreen.tsx`):** Moved Starred / Saved / Deleted notices out of layout flow into brief portaled floating pills (`1.6s`) so nothing pushes the sticky-note stack or photo downward. Shortened Pets reward toast duration to `2.4s`.
- **Consistent Pets Vector Icons (`PetsScreen.tsx`, `petLogic.ts`, `petApi.ts`):** Replaced all emoji icons across outfits (`OutfitGlyph`), decor (`DecorGlyph`), the Feed button, upgrade descriptions, and celebration toasts with matching `lucide-react` icons.
- **Cleaner `All 10` Room View (`PlushieRoomScene.tsx`):** Removed the 3-dot tummy bar beneath pets in `All 10` view — hungry kids (`0/3`) show only a crisp food (`Cookie`) icon, while the full 3-bar meter stays in `Close-Up`.

### 2026-12-25 — Seamless Top Bar, Unified Stories Player, Edge Swipe-Back, Flying Daily Q Envelope & Swipe-to-Peek Doodle Board
- **Seamless iOS Status Bar & Top Bar (`index.html`, `src/lib/theme.ts`, `src/styles/app.css`):** Switched `apple-mobile-web-app-status-bar-style` to `default`, updated the single persistent `meta#kristance-theme-color` in-place with an rAF repaint flush, changed root height to `100%`, made `.ios-topbar` solid `var(--bg)`, and moved `--ambient-glow` strictly onto `.ios-content` so there is zero color seam between the status bar and app header across all 4 themes.
- **Unified Instagram Stories Player (`ClipViewerModal.tsx`, `DailyVlogPlayerModal.tsx`, `src/lib/timeline.ts`):** `Play All` now renders the exact same Stories viewer as tapping a collapsed clip (with 3-clip parallel pre-decryption & hidden `<video preload="auto">`), spells out the full date (e.g. `December 24, 2026`), drives the top progress bar at 60fps via `requestAnimationFrame` + `transform: scaleX(...)`, adds **hold-to-pause / release-to-resume** (subtle overlay dim, no chunky banner), keeps edge-tap prev/next in `Play All`, and auto-pauses during replies/drawers/voice recording.
- **Native Left-Edge Slide-to-Go-Back (`IosSheet.tsx`, `ClipViewerModal.tsx`):** Added real-time iOS left-edge swipe dismissal (`clientX <= 36`, safely ignoring `<canvas>` touches so drawing near the edge never closes Doodle Board).
- **Flying Daily Question Envelope (`DailyQuestionFlyer.tsx`, `TodayScreen.tsx`):** An animated SVG parchment envelope with a crimson heart wax seal flies in on **Today** whenever the Daily Q is waiting (`partner_only` or `neither`), gently bobs until tapped to open the sheet, and can be tucked away cleanly per state/day.
- **Doodle Matching Stamps, Dual Erasers & Swipe-to-Peek Board (`src/lib/doodle.ts`, `DoodleCanvas.tsx`, `DoodleSheetModal.tsx`):** Stamp buttons now render the exact same vector paths/ink color as the canvas via `DoodleStampPreview`. Split erasing into **Pixel** (paints paper color across interleaved strokes & stamps) and **Object** (tap or swipe over any stroke or stamp to remove the whole object respecting z-order) with snapshot Undo. Redesigned the **Board** as a tactile **swipe-to-peek sticky-note stack** with translucent washi tape, handwritten `Caveat` captions, live peeking reveal underneath as you lift the top note, 2-tap delete confirm, and filmstrip scrubber.
- **Tests (`scripts/test-timeline.mjs`, `scripts/test-doodle.mjs`):** Added unit tests for `formatSpelledOutDate`, `order`/`isEraser` persistence, `findHitStampIndex`, `findHitStrokeIndex`, and `findTopHitObject`.

### 2026-12-25 — Instagram Stories Clip Viewer, Collapsed-Card Reactions & Streamlined Day Vlog
- **Streamlined Daily Vlog Player (`DailyVlogPlayerModal.tsx`):** Removed the bottom 4-button playback bar (`Prev / Pause / Sound / Next`) in favor of fluid edge taps, center pause tap, pull-down-to-exit, and sleek top-right circular Mute + `X` buttons.
- **Instagram Stories Clip Viewer (`ClipViewerModal.tsx`, `src/lib/reactions.ts`):** Redesigned the full-screen clip viewer with pull-down-to-dismiss (scale/radius/backdrop fade), slim top progress bar, Mute + `⋯` overflow menu (`Save to iPhone`, `Delete Clip` with confirm) + `X` button, single-tap play/pause, bottom IG-style Reply & Reaction Dock (encrypted `reply:` text replies inside existing `clip_reactions.emoji_ciphertext` with zero SQL migrations, quick heart, emoji + plushie sticker tray, and up-to-15s voice note recording with Cancel), plus a tappable Activity Pill opening the **Reactions & Replies** drawer.
- **Collapsed MomentDeck Double-Tap & Corner React (`MomentDeck.tsx`, `TodayScreen.tsx`):** Moved double-tap floating heart bursts onto collapsed clip cards on **Today**, added a bottom-right corner React button opening a compact emoji/sticker/Reply popover, and rendered a tappable reactions/replies pill to inspect who reacted or jump straight into the Activity Drawer.
- **Tests (`scripts/test-reactions.mjs`):** Added unit tests for `encodeClipReply`, `parseClipReply`, `classifyTextReaction`, and `formatReactionBadge`.

### 2026-12-25 — iOS Status Bar Theme Fix + Wave B: Today & Emotional Moments
- **iOS Status Bar Theme Fix (`index.html`, `public/manifest.webmanifest`, `src/lib/theme.ts`, `src/main.tsx`):** Removed hardcoded `manifest.theme_color` and switched to a single dynamic `<meta name="theme-color">` (replaced cleanly on every theme/OS change) plus a pre-paint inline `<script>` and `black-translucent` status bar mode so switching between **Midnight Navy**, **Forest Pine**, **Linen & Rose**, and **Blush & Velvet** repaints the very top iPhone bar immediately.
- **Wave B.1 — Live Sky Backdrop on Partner Pulse (`src/lib/pulse.ts`, `PartnerPulseStrip.tsx`):** Reflects Tiff's real-time local sky/weather (`sunrise`, `day`, `golden`, `rain`, `snow`, `night`) with subtle CSS stars, rain shimmer, snow drift, and golden-hour glow.
- **Wave B.2 — Wax-Seal Envelope Reveal for Daily Question (`DailyQuestionSheetModal.tsx`):** Folded envelope with pulsing red wax seal when partner answered first, calm dashed locked seal while waiting, spring unfurl on reveal, and gliding `Today | Journal` tabs.
- **Wave B.3 — Double-Tap Heart Bursts & Plushie Sticker Reactions (`src/lib/reactions.ts`, `ClipViewerModal.tsx`, `MomentDeck.tsx`):** Double-tap any clip (above the video control bar) to burst 3 floating hearts + `❤️` reaction, plus 6 encrypted **plushie sticker reactions** (*Rogers Yay!, Ellie Blush, Miffy Love, Bows Cozy, Chubs Hugs, Charles Cool*) with zero SQL migrations.
- **Wave B.4 — Angled Sticky-Note Doodles & Vector Stamps (`src/lib/doodle.ts`, `DoodleCanvas.tsx`, `DoodleSheetModal.tsx`):** Added 5 tappable vector stamps (`heart`, `star`, `sparkle`, `flower`, `paw`) rendered on-canvas and in exported 1080px PNGs, unified stroke+stamp Undo history, gliding `Draw | Board` tabs, and a tilted sticky-note hero frame with translucent washi tape.

### 2026-12-24 — Wave A: Midnight Navy & Theme Picker, Fraunces/Caveat Typography, Gliding Motion & 3D Spinning Globe (`cobe`)
- **Idea Bank Saved ([IDEA_BANK.md](file:///Users/krissutantio/Documents/ANTIGRAVITY/Kristance/docs/IDEA_BANK.md)):** Documented all brainstormed visual, emotional, and feature-enhancement waves for gradual rollout.
- **Curated Theme Picker (`src/lib/theme.ts`, `src/styles/tokens.css`, `src/components/SettingsScreen.tsx`):** Added **4 full Light + Dark themes** selectable per iPhone under **You → Appearance & Sound**: **Midnight Navy** *(default — Tiff's #1 favorite: starlight navy, forest sage & champagne gold)*, **Forest Pine** *(her classic favorite)*, **Linen & Rose**, and **Blush & Velvet**. Added `--on-primary` contrast tokens so champagne-gold dark buttons stay crisp and legible.
- **Self-Hosted Editorial & Handwritten Fonts (`@fontsource/fraunces`, `@fontsource/caveat`):** Bundled locally (works offline!) for warm serif titles, countdown numerals, Daily Question prompts, and `Caveat` handwritten Memory Map notes & doodle captions.
- **Dynamic Motion & Optional Cozy Audio (`GlidingTabs.tsx`, `BottomTabBar.tsx`, `cozyAudio.ts`):** Added spring-gliding `layoutId` active pills across the bottom dock and every tab switcher, subtle breathing `--ambient-glow`, and a `< 1 KB` procedural Web Audio API sound engine (toggleable in **You → Appearance & Sound**) with soft taps, plushie pops, reveal chimes, and Watch Queue spin ticks.
- **Interactive 3D Spinning Globe (`src/components/MemoryMapGlobe.tsx`):** Powered by `cobe` v2.2.1 (zero API keys, ~5 KB WebGL) inside **Visit → Map** with **`3D Globe | 2D Map`** toggle, live theme-synced colors, glowing 3D home-city arc, `Us` / `Visited` / `Dream` markers, momentum drag-to-spin, idle auto-rotation, and smooth auto-rotation to any pin tapped in the directory.

### 2026-12-24 — Watch Queue Spin Spotlight + V2 Step 7: Weekly Cozy Cup Competition
- **Watch Queue Spin Spotlight Card (`src/components/WatchQueuePanel.tsx`):** Upgraded **Pick for us** so spinning reveals a full **Tonight's Pick** Spotlight Card right above the list (mirroring Memory Map's spotlight UX) with the note/description first, media badge, optional Open Link pill, **Start Watching/Listening** (or **Mark Done**), **Spin Again**, and **Edit** — without auto-expanding a duplicate list row below.
- **Per-Partner Interaction Counter & Weekly Cozy Cup (`017_v2_weekly_competition.sql`, `weeklyStats.ts`, `weeklyStatsApi.ts`, `WeeklyCompetitionCard.tsx`):**
  - Added `public.partner_weekly_stats` and atomic `increment_weekly_stat()` RPC (self-write RLS, explicit `authenticated` + `service_role` grants, Realtime sync).
  - Pure week math (`UTC Mon–Sun`), weighted scoring (`Cuddles +1 cap 100/wk · Feeds +3 · Check-ins +4 · Doodles +6 · Clips +8 · OOTD & Daily Q +10`), head-to-head tug-of-war bar, completed-week crowns, and last week's champion.
  - Wired non-blocking tracking across `PetsScreen` (`cuddles`, `feeds`), `TodayScreen` (`clips`, `checkins`, `questions` guarded against edits, `doodles`), and `OotdScreen` (`ootds` guarded once-a-day).
  - Placed **Weekly Cozy Cup** right inside **Pets → Stats** above the existing Both-Partner Daily Streak card with `This Week | Last Week | All Time` switcher and live local cuddle bump.

### 2026-12-24 — V2 Step 6 (Idea #3): Shared Watch / Listen Queue
- Added `supabase/migrations/016_v2_watch_queue.sql` (`public.watch_queue_items` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync) and `WatchQueueRow` in `src/lib/supabase.ts`. *(No Edge Function redeploy needed — `'watch_queue'` alerts were already deployed in Step 4!)*
- Built `src/lib/watchQueue.ts` (+ `scripts/test-watch-queue.mjs` wired into `npm test`) with safe URL validation (`http:`/`https:` only), platform auto-detection (Netflix, Spotify, YouTube, Apple TV/Music/Podcasts, Hulu, Disney+, Prime, Crunchyroll, Max, Letterboxd), encrypted payload codec with per-partner 1–5 star ratings, filtering/sorting, and **Pick for Us** randomizer.
- Built `src/lib/watchQueueApi.ts` and `src/components/WatchQueuePanel.tsx` (`Queue | Done | All`, media type strip, `In Progress` / `Up Next` sections, expandable inline detail drawer with Open Link, status stepper, confetti on `Done`, ratings, 2-tap Delete, and swipe-down Add/Edit `<IosSheet>`).
- Upgraded `VisitScreen.tsx` to a 3-way **`Countdown | Map | Queue`** segmented bar and updated the `Visit` top-bar subtitle in `App.tsx`.
- Bumped **Per-Partner Interaction Counter & Weekly Competition** to #2 right after this, ahead of Keepsake Visit Video and Open-When Capsules.

### 2026-12-24 — Full-App Native iOS 26 UI/UX Revamp + Vlog Camera Flash
- **Memory Map Pill & Sort Order Fix (`src/components/MemoryMapPanel.tsx`):** Switched the 3-way filter bar from 2-column `.segmented` to `.segmented-3` so **`All | Visited | Dream`** stays cleanly on one single row inside a sleek iOS track; swapped sort pills to **`Timeline | A–Z | Recent`**; removed curved row-divider corner hooks on `.map-list-row`.
- **Vlog Camera Flash & Native Shutter Bar (`src/components/ClipRecorderModal.tsx`):** Added floating circular **Flash** (`Zap`/`ZapOff`) and **Flip** buttons over the camera preview, **Front Screen Flash** (bright warm-white OLED glow frame for low-light selfies on every iPhone), best-effort **Rear LED Torch** (`applyConstraints({ torch })` with graceful Safari fallback copy), auto torch cleanup on flip/stop/close, and a tactile centered circular shutter button that morphs into a stop square while recording.
- **Full-App Native iOS 26 Surface & Hierarchy Revamp (`tokens.css`, `app.css`, `App.tsx`, `BottomTabBar.tsx`, `SettingsScreen.tsx`, `OotdScreen.tsx`):**
  - Warmed both Light Linen and Cozy Espresso Dark Mode with softer ambient shadows, translucent hairlines (`--hairline`), elevated inner segment thumbs (`--surface-elevated` / `--segment-track`), and crisp `::selection`, `caret-color`, and `:focus-visible` styling.
  - Upgraded **all** segmented controls (`.segmented`, `.segmented-3`, `.segmented-4`) from bulky pill outlines to sleek native iOS `12px` tracks with `9px` lifted thumbs.
  - Flattened nested box-in-box lists across **Visit** (Countdown boxes + checklist), **Memory Map**, and **Pets** (Upgrades + Wardrobe chips) into hairline-divided iOS rows.
  - Added blush pill active indicator (`.tab-icon-wrap`) in `BottomTabBar`, compact lock badge (`.e2ee-badge`) in the `Today` top bar, semantic color-coded icon badges (`amber`, `sage`, `sky`, `oat`, `danger`) in `SettingsScreen`, and shimmer loading skeletons on `OotdScreen`.

### 2026-12-24 — Memory Map UX Revamp & Encrypted Keepsake Photo
- **Tap-Pin Spotlight Card:** Tapping a map pin or directory row opens an inline spotlight card immediately beneath the map showing the **note/description first** (or a prompt to add one), formatted date, optional encrypted keepsake photo with frosted **Save** button and fullscreen lightbox, and cleanly separated `Mark Visited` / `Edit` vs 2-tap `Delete` actions.
- **Organization & Sorting (`All | Visited | Dream` + `Timeline | Recent | A–Z`):** Added structured optional `Month / Day / Year` date selectors for chronological **Timeline** sorting (visited newest-first, dream soonest-first, undated at the bottom), **Recent** added order, and **A–Z grouped by Country A–Z first, then City A–Z** (with legacy comma-separated label inference and Open-Meteo `city`/`country` fields).
- **Optional 1 Encrypted Keepsake Photo per Pin:** Zero SQL migrations — metadata (`photoPath`, `photoIv`, `photoMime`) lives inside the existing encrypted `memory_pins.payload_ciphertext` JSON, and compressed `<= 1080px` JPEG ciphertext uploads to `{coupleId}/memory/{photoId}.enc` (`upsert: false` matching `couple-media` RLS) with local IndexedDB caching, background cache warming, and automatic cleanup on replace/remove/delete.
- **Map Ergonomics & Tokens:** Moved all map colors to semantic Light/Dark tokens in `src/styles/tokens.css`, added generous invisible thumb hit targets and drag-vs-tap gating on pins, and kept the two sky-blue home-city dots strictly non-clickable (`pointer-events: none`).
- **Impeccable & Intent Polish:** Flattened nested list cards into hairline-divided iOS grouped rows with `42×42px` rounded photo thumbnails, consistent `44px` close hit target, skeleton photo loaders, offline empty fallback, and `prefers-reduced-motion` guard.

### 2026-12-24 — Multi-Level 3-Bar Tummy Meter per Plushie Kid
- Upgraded `pet_state.kid_fed_at` (zero SQL migrations, backwards-compatible with legacy ISO strings) to store `{ level, at }` entries powering a **3-bar tummy meter** per kid (`0/3 Hungry → 1/3 Peckish → 2/3 Happy → 3/3 Full`, decaying 1 bar every 6 hours).
- Updated `src/lib/petLogic.ts`, `src/lib/petApi.ts`, and `scripts/test-pet.mjs` so feeding adds `+1` bar per kid (`1 🍪` each), partial feeds prioritize hungriest kids first, full (`3/3`) kids cannot be overfed, and `getTotalTummyBars` sums out of `30`.
- Added 3-dot tummy pills in `All 10` view & Wardrobe strip, plus a visual 3-bar `.tummy-meter` with live label (`Hungry / Peckish / Happy / Full · Xh`) inside Close-Up Studio.

### 2026-12-24 — V2 Step 5 (Idea #4): Private Encrypted Memory Map
- Added `supabase/migrations/015_v2_memory_map.sql` (`public.memory_pins` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync) and `MemoryPinRow` in `src/lib/supabase.ts`.
- Built `src/lib/memoryMap.ts` (+ `scripts/test-memory-map.mjs` wired into `npm test`), `src/lib/memoryMapApi.ts`, `src/components/MemoryMapCanvas.tsx` (offline stylized SVG world atlas, real `[lat, lon]` coastlines, home-city arc, pan/zoom/region pills), and `src/components/MemoryMapPanel.tsx` (Open-Meteo search, zero GPS, encrypted coords/notes, `Mark Visited`, edit, delete).
- Wired **`Countdown | Map`** toggle into `src/components/VisitScreen.tsx` with full Light/Dark Mode styling in `src/styles/app.css`.

### 2026-12-24 — V2 Step 4 (Idea #2): Encrypted Doodle Board & Sticky Notes
- Added multi-level tummy meter per plushie kid to `PROJECT.md` and `docs/PROGRESS.md` wishlist.
- Added `supabase/migrations/014_v2_doodles.sql` (`public.doodles` with explicit `authenticated` + `service_role` grants, paired-couple RLS, 30-day non-favorite TTL, and Realtime sync) and `DoodleRow` in `src/lib/supabase.ts`.
- Extended `src/lib/promptSchedule.ts`, `scripts/test-schedule.mjs`, and `supabase/functions/kristance-scheduler/index.ts` with generic push alerts for `doodle`, `watch_queue`, and `memory_map` (one-time Edge Function deploy for Ideas #2–#4) plus expired non-favorite doodle cleanup.
- Built `src/lib/doodle.ts` (+ `scripts/test-doodle.mjs` wired into `npm test`), `src/lib/doodleApi.ts`, `src/components/DoodleCanvas.tsx` (Retina quadratic Bézier canvas + 1080px PNG export), and `src/components/DoodleSheetModal.tsx` (`Draw | Board` sheet with paper tints, 6 inks, eraser, brush sizes, undo/clear, favorites, PNG Save to iPhone, and delete).
- Wired compact **Doodle** 3rd glance pill into `TodayScreen.tsx` (zero extra vertical scroll!) with Realtime & offline caching.

### 2026-12-24 — Phase B2: 1 Cookie per Kid, Per-Kid Fullness & Daily Treat Basket
- Added `supabase/migrations/013_v2_kid_fullness.sql` (`kid_fed_at`, `last_treat_basket_date` on `pet_state` with explicit `authenticated` + `service_role` grants).
- Updated feeding math in `src/lib/petLogic.ts` & `src/lib/petApi.ts` so **each kid takes 1 cookie** (`Feed All 10` consumes `10 🍪`), every fed kid stays **Well Fed for 12 hours**, tapping a kid's `🍪` bubble feeds just that kid (`-1 🍪`, `+heartsPerSnack ❤️`), and `🍪` bubbles only spawn on hungry kids.
- Rebalanced generous cookie rewards (Clip `+3`, both-posted bonus `+5`, OOTD `+4`, Daily Question `+4`) and added a free once-a-day **Daily Treat Basket (`+10 🍪`)** guarded by `pet_reward_claims`.
- Updated `PetsScreen.tsx` with the `Daily Treat Basket` claim banner, smart Feed button (`Feed All 10`, `Feed N Hungry Kids`, or sage `All 10 kids are well fed!`), and `Well Fed: X/10` readout.

### 2026-12-24 — Phase B: Interactive Cozy Care Plushie Room & Upgrades
- Added `supabase/migrations/012_v2_cozy_care_upgrades.sql` (`hearts_count`, `total_hearts_earned`, `care_upgrades`, `last_hearts_collected_at` on `pet_state` with explicit `authenticated` + `service_role` grants).
- Extended `src/lib/petLogic.ts` & `scripts/test-pet.mjs` with the two-currency Cozy Care economy (**Hearts** from cuddling/bubbles/feeding/away Music Box + **Snacks** from real-world posts), 5 upgradable items (*Fluffier Hugs, Heart Magnet, Happy Tummies, Music Box, Snuggle Pile*), 12-hour capped passive hearts math, and compact number formatting.
- Added `recordPlushieCare`, atomic `buyCareUpgrade`, `collectAwayHearts`, and feeding Heart rewards in `src/lib/petApi.ts`.
- Upgraded `src/components/PlushieRoomScene.tsx` with autonomous roaming across couch & floor (depth-sorted, facing flip isolated from overlays), floating `❤️` / `🍪` request bubbles, rising `+N ❤️` heart popups, and matched `360×272` backdrop SVG coordinates.
- Upgraded `src/components/PetsScreen.tsx` with live dual currency pills, Music Box away-hearts collect banner, debounced + unmount-flushed care syncing, and a 4-tab switcher (`Upgrades | Wardrobe | Decor | Streak`).
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Phase A: Setlog-Style Synchronized Today Deck & Full-App Tab Declutter
- Added DST-safe cross-timezone moment helpers in `src/lib/timeline.ts` (`getUtcHourBucket`, `getDayUtcBounds`, `formatHourInTimezone`, `formatSyncedHourBadge`, `buildSyncedMomentSlots`, and true-UTC `sortClipsChronologically`) with 4 new unit tests in `scripts/test-timeline.mjs`.
- Created `src/components/MomentDeck.tsx`: stacked dual-video hourly viewer (Partner on top, You on bottom) starting at the earliest recorded hour of the day, matching both partners by real-world UTC hour (e.g. `7 AM PST · 10 AM EST`), with segmented hour progress bar, `< / >` arrows, swipe/edge-tap navigation, inline looping preview with per-pane mute toggles, neighbor pre-decryption, and `Play All` Day Vlog shortcut.
- Added compact glance-row modes to `PartnerPulseStrip.tsx` and `DailyQuestionStrip.tsx` and rewrote `TodayScreen.tsx` to query clips by exact UTC day bounds, sync Realtime inserts by timestamp, and fit inside a single iPhone screen with zero excessive scrolling.
- Decluttered `SettingsScreen.tsx` (`You` tab) into a native iOS grouped settings list where every section opens inside a swipe-down `IosSheet`.
- Tightened `PetsScreen.tsx` (`Pets` tab) by merging `Pick a Kid` + `Wardrobe & Shop` into one card with a single-row horizontal `.plushie-strip`.
- **Upcoming next (Phase B):** Interactive Cozy Care Plushie Room — roaming kids, floating heart/cookie request bubbles, and dual currency (**Hearts** from cuddling/bubbles → Cuddle Power upgrades + **Snacks** from clips/OOTDs/questions → feeding, outfits & decor).

### 2026-12-24 — V2 Step 3: Immersive Plushie Room (All 10 Kids, Themes & Decor)
- Added `supabase/migrations/011_v2_plushie_room.sql` (`room_theme`, `unlocked_themes`, `room_decor`, `unlocked_decor`, `total_pets` on `pet_state` with explicit `authenticated` + `service_role` grants).
- Extended `src/lib/petLogic.ts` & `scripts/test-pet.mjs` with 4 cozy room themes, 6 toggleable/purchasable decor props, 30 personality quips (3 per kid), time-of-day window sky mapping, and purchase/toggle helpers.
- Built `src/lib/petApi.ts` helpers (`buyRoomTheme`, `selectRoomTheme`, `buyRoomDecor`, `toggleRoomDecorItem`, debounced `recordPlushiePets`).
- Built `src/components/PlushieRoomScene.tsx` showing all 10 stuffed animal kids together (bench + woven rug) with live time-of-day sky, tap-to-pet bounce/hearts/speech bubble, staggered feed celebration, dim nap state, and `All 10` / `Close-Up` mode.
- Upgraded `src/components/PetsScreen.tsx` with a clean `Wardrobe | Room Decor | Streak` segmented switcher and full Light/Dark Mode room styling in `src/styles/app.css`.
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Live auto-sync fix on iPhone resume & Daily Question waiting state
- Added debounced `visibilitychange` / `focus` / `online` re-fetch in `TodayScreen.tsx` (clips, check-ins, Daily Question answers) and `App.tsx` (`profiles`) so waking Kristance after a notification or lock screen immediately picks up partner updates missed while iOS paused the WebSocket.
- Updated `DailyQuestionSheetModal.tsx` to fetch fresh answers on open, gently poll every 6s while waiting on the sealed screen (`state === 'mine_only'`), and key decrypted text by `${row.id}:${row.answer_iv}` so edited answers re-decrypt cleanly.

### 2026-12-24 — V2 Step 2: Daily Question (Blind Reveal & Encrypted Journal)
- Added `supabase/migrations/010_v2_daily_question.sql` (`daily_question_answers` with explicit `authenticated` + `service_role` grants, owner-scoped write RLS, paired-couple read RLS, and Realtime sync).
- Built `src/lib/dailyQuestion.ts` (60 curated prompts across 5 categories, deterministic FNV-1a daily picker, strict blind-reveal state check, anti-cheat claim key), `scripts/test-daily-question.mjs`, and `src/lib/dailyQuestionApi.ts`.
- Added `awardDailyQuestionBothAnswered()` (+2 Cozy Snacks once per day via `pet_reward_claims`) in `src/lib/petApi.ts`.
- Extended `kristance-scheduler/index.ts` and `src/lib/promptSchedule.ts` with generic `'daily_question'` partner push alerts.
- Built `DailyQuestionStrip.tsx` and `DailyQuestionSheetModal.tsx` (with strict blind-reveal decryption, edit support, confetti unlock, and past-answers **Journal**), wired live into `TodayScreen.tsx` with `offlineCache` and Realtime sync.
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — V2 Step 1: Partner Pulse & Gentle Check-Ins (default °F)
- Added `supabase/migrations/009_v2_pulse_checkins.sql` (coarse manual-city weather fields defaulting to **°F**, encrypted status fields on `profiles`, `last_checkin_push_at`, and `partner_checkins` with explicit `authenticated` + `service_role` grants, RLS, and Realtime sync).
- Built `src/lib/pulse.ts` (+ `scripts/test-pulse.mjs`), `src/lib/weather.ts` (free Open-Meteo geocoding + weather with zero GPS and 30m/3h caching), and `src/lib/pulseApi.ts`.
- Extended `kristance-scheduler/index.ts` and `src/lib/promptSchedule.ts` with `'check_in'` pushes (generic wording only, 30-min server-side cooldown, respects quiet hours/pause, 30-day pruning of old check-ins).
- Built `PartnerPulseStrip.tsx`, `PulseSheetModal.tsx`, and `WeatherCityCard.tsx` (`°F`/`°C` toggle, default `°F`), wired into `TodayScreen.tsx`, `SettingsScreen.tsx`, and Realtime `profiles` sync in `App.tsx`.
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Day Vlog fast preloading & auto-exit
- Added a 16-item in-memory decrypted blob LRU cache (`loadDecryptedMediaBlob` + `clearMemoryMediaCache`) and parallel cache warming (`concurrency = 3`) in `src/lib/clipsApi.ts`.
- Wired `warmMediaCache()` for every selected date on `TodayScreen.tsx` (including cached hydration) so clips start warm before tapping **Play Day Vlog**.
- Updated `DailyVlogPlayerModal.tsx` to dedupe in-flight decrypts, swap synchronously when already decrypted (zero loading flash), pre-decrypt the next 3 clips in parallel, pre-buffer the next MP4 in a hidden `<video preload="auto">`, and **auto-exit back to Today** after the final clip (removing the replay/exit screen).
- Cleared in-memory decrypted blobs on cache clear, unpair, sign-out with key wipe, and account deletion.

### 2026-12-24 — Wave 1 & Wave 2 Native iOS UI/UX Polish (+ `git push` HTTP 400 fix)
- **Fixed `git push` HTTP 400:** Soft-reset the unpushed skill commit (`7acb2e7`), untracked `.agents/` + `skills-lock.json`, and added `.agents/`, `.claude/`, and `skills-lock.json` to `.gitignore` so skills stay available locally in Antigravity while GitHub pushes stay fast and tiny.
- **Wave 1 (zero-bloat craft floor):** Added centered 3-column `<ModalHeader>`, `44×44px` touch targets across all controls, native `.ios-switch` toggle (`role="switch"`), `prefers-reduced-motion` guard, `tabular-nums`, `11px` plushie & tab labels, merged duplicate `.wardrobe-chip` CSS, plain-English Settings/offline copy cleanup, and moved destructive `Delete` actions to calm bottom zones away from `Save to iPhone`.
- **Wave 2 (native feel & Dark Mode):** Added `lucide-react`, `motion`, and `canvas-confetti` (split into a dedicated Vite `ui` chunk). Built `<IosSheet>` with spring slide-up + swipe-down-to-dismiss grabber handle, Stories-style left/center/right tap zones + swipe-down dismissal on `DailyVlogPlayerModal`, `MotionConfig` + subtle tab transitions, cozy confetti bursts on streaks/unlocks/visit day, and first-class **Cozy Espresso Dark Mode** (`prefers-color-scheme: dark`) across all semantic tokens and dual `theme-color` meta tags.
- **Health score:** Updated `docs/UX_UI_AUDIT.md` from `13/20` → `18/20`.

### 2026-12-24 — Installed Impeccable (UI) & Intent (UX) skills + full audit
- Installed `impeccable` (v4.13.20) and all 18 `intent` UX skills (v1.7.6) into `.agents/skills/` (zero app bundle/runtime impact).
- Created `DESIGN.md` ("The Linen Scrapbook" design system following Impeccable's spec with exact tokens, typography, shape/layout rules, and Do's/Don'ts).
- Created `docs/UX_UI_AUDIT.md` combining **Intent** UX/anti-pattern evaluation and **Impeccable** native technical audit (`13/20`, prioritized P1–P3 findings, and Waves 1–3 roadmap).

### 2026-12-24 — Instant partner activity push notifications (`notify_partner`)
- Added pure helpers `shouldNotifyPartnerActivity()` and `buildPartnerActivityPayload()` in `src/lib/promptSchedule.ts` (+ unit tests in `scripts/test-schedule.mjs`).
- Added JWT-authenticated `notify_partner` action in `supabase/functions/kristance-scheduler/index.ts` (zero new SQL or secrets) sending generic, content-free pushes to the paired partner while respecting pause/snooze and local waking hours.
- Added best-effort `notifyPartnerActivity()` in `src/lib/pushApi.ts` and wired it into `TodayScreen.tsx` (`new_clip`), `OotdScreen.tsx` (`new_ootd`), `ClipViewerModal.tsx` (`clip_reaction` for emoji & voice notes), and `OotdViewerModal.tsx` (`ootd_reaction`).
- Updated `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Step 6b: Portal modals, OOTD offline cache, both-partner streaks & Snack Shop
- **Escaped iOS stacking context (`src/components/Portal.tsx`):** Portaled all 6 full-screen modals and `.floating-toast` banners into `document.body` and switched `.sheet-shell`/`.vlog-sheet` from `100dvh` to `100%`, fixing both hidden Daily Vlog controls (covered by `.ios-tabbar`) and the obscured exit button on hourly clip rewatch (covered by `.ios-topbar`).
- **Clear viewer navigation & vlog feedback:** Added explicit `‹ Back` pill buttons to `ClipViewerModal` and `OotdViewerModal`, plus crisp `⏮ Prev · ⏸ Pause · 🔊 Sound · ⏭ Next` controls and a translucent `Paused · Tap to resume` pill in `DailyVlogPlayerModal`.
- **OOTD & favorite offline caching:** Added `warmMediaCache()` in `src/lib/clipsApi.ts`, background warm-up on paired launch in `App.tsx`, mutation/Realtime `offlineCache` syncing in `OotdScreen` & `TodayScreen`, `cached` badge + immediate star warming in `OotdViewerModal`, and clear `"Not cached offline"` fallback in `DecryptedThumb`.
- **Both-partner 5-task daily streak & Snack Shop (`supabase/migrations/008_step6_streaks_shop.sql`):** Organized outfits into 5 streak unlocks (`1, 3, 5, 10, 15` days where both partners complete `1 OOTD + 2 hourly clips + 2 feeds`), 4 Snack Shop skins (spend Cozy Snacks), and 2 activity milestones (`1st clip`, `10× feeds`). Kept OOTD rewards strictly once per day per partner (`+2 snacks` + `1/1` task credit).
- **Tests:** Expanded `scripts/test-pet.mjs` to cover the 5-task daily tracker, 15-day streak unlocks & gap reset, Snack Shop validation, once-a-day OOTD reward, and milestones.

### 2026-12-24 — Step 6 polish: 5 real-iPhone fixes
- **Vlog controls fixed:** Added `min-height: 0` to `.vlog-stage` and `max-height: 100%` to `.vlog-video` in `src/styles/app.css` so **‹ Prev · Pause/Play · Sound · Next ›** stay pinned cleanly above the Home Indicator.
- **Per-plushie anatomical anchors:** Added `PLUSHIE_ANCHORS` in `src/components/PlushieArt.tsx` so bow ties, scarves, sunglasses, headphones, and hats sit naturally on all 10 kids (including Bows, Ellie, and Chubs).
- **Anti-cheat reward claims:** Added `supabase/migrations/007_step6_pet_upgrades.sql` (`pet_reward_claims` with no `DELETE` grant for `authenticated`) and wired permanent claim keys (`clip:user:date:hour`, `ootd:user:date`, `both_bonus:date`) into `src/lib/petApi.ts`.
- **Per-kid outfits:** Added `pet_state.plushie_outfits` JSONB map so each of the 10 stuffed animals wears and keeps their own outfit in both the spotlight room and the 5×2 crew grid.
- **Offline tab switching:** Built `src/lib/offlineCache.ts` (encrypted rows only) and wired instant offline-first hydration into `TodayScreen`, `OotdScreen`, `VisitScreen`, and `PetsScreen`.

### 2026-12-24 — Step 6 built (Version 1 complete!)
- Built `src/components/DailyVlogPlayerModal.tsx` (chronological Stories-style daily vlog player with segmented progress bar, background pre-decryption of the next clip, iOS autoplay fallback, Prev/Pause/Sound/Next, and end-of-day replay).
- Added `sortClipsChronologically()` in `src/lib/timeline.ts` (+ unit test in `scripts/test-timeline.mjs`).
- Updated `computeClipReward()` in `src/lib/petLogic.ts` to also unlock a welcome outfit on clip #1 (+ updated `scripts/test-pet.mjs`).
- Upgraded reward banners in `TodayScreen.tsx` and `OotdScreen.tsx` to pinned `.floating-toast` notifications with dismiss button.
- Added subtle offline banner in `App.tsx` and vendor chunk splitting (`react`, `supabase`) in `vite.config.ts`.
- Wrote plain-English upkeep & 7-day Supabase restore guide in `docs/UPKEEP.md`.
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Step 5 confirmed on iPhone (with post-v1 note)
- Plushie room & all 10 kids load on iPhone.
- Post-v1 wishlist note: make the plushie room more engaging and immersive.

### 2026-12-24 — Step 5 built + Save to iPhone placement fix
- Moved **Save to iPhone** and **Delete** directly beneath the photo/video in `OotdViewerModal.tsx` and `ClipViewerModal.tsx`, and added safe-area bottom padding inside modal sheets so actions are always visible without scrolling.
- Added `supabase/migrations/006_step5_pet.sql` (`pet_state` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime publication).
- Built `src/lib/petLogic.ts`, `src/lib/petApi.ts`, custom SVG artwork for all 10 stuffed animal kids + 11 outfits + 3-stage suitcase in `src/components/PlushieArt.tsx`, and `src/components/PetsScreen.tsx`.
- Hooked best-effort reward triggers + toast messages into `TodayScreen.tsx` and `OotdScreen.tsx` (both-posted daily bonus included).
- Added `scripts/test-pet.mjs` (`npm test` now covers all 5 test suites).
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Step 4 OOTD confirmed on iPhone
- Verified OOTD upload, side-by-side view, Calendar, and Favorites working on iPhone.

### 2026-12-24 — Step 4 built
- Added `supabase/migrations/005_step4_visit_ootd.sql` (`next_visit_*` on `couples` + `set_next_visit()` RPC, `visit_todos`, `ootd_posts`, `ootd_reactions`, explicit `authenticated` + `service_role` grants, strict paired-couple RLS, and Realtime publication).
- Extended `supabase/functions/kristance-scheduler/index.ts` cleanup to remove expired non-favorite OOTD photos while strictly preserving starred favorites (Option B).
- Built `src/lib/visitOotd.ts`, `src/lib/imageCompress.ts`, `src/lib/visitApi.ts`, and `src/lib/ootdApi.ts`.
- Built `VisitScreen.tsx`, `OotdScreen.tsx`, `OotdComposerModal.tsx`, and `OotdViewerModal.tsx`, wired live into **Visit** and **OOTD** tabs with Realtime `couples` sync in `App.tsx`.
- Added `scripts/test-visit-ootd.mjs` (`npm test` now covers all 4 test suites).
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Step 3 confirmed on iPhone
- Verified live Apple APNs test push (`"Hourly prompts are connected!"`) and non-selectable native tiles/chrome.

### 2026-12-24 — Step 3 fix: Explicit `service_role` grants for Edge Function
- Added least-privilege `service_role` grants on `push_subscriptions`, `profiles`, `couples`, `clips`, and `clip_reactions` in `supabase/migrations/003_step3_prompts.sql` to resolve `HTTP 500: permission denied for table push_subscriptions`.

### 2026-12-24 — Step 3 fixes: iOS text selection, Edge Function error unwrap & clean push refresh
- Moved `-webkit-user-select: none` / `-webkit-touch-callout: none` onto `*, *::before, *::after` (with opt-in for inputs, selects, textareas, `.mono-box`, and `.selectable`) so iOS Safari cannot highlight `"busy or asleep"` or tiles.
- Updated `subscribeToRemotePush()` in `src/lib/push.ts` to unsubscribe and recreate the subscription when forced or when `applicationServerKey` differs from `VITE_VAPID_PUBLIC_KEY`.
- Updated `sendRealTestPush()` in `src/lib/pushApi.ts` to sync the current subscription first and unwrap real `HTTP status: message` details from Supabase `FunctionsHttpError.context`.

### 2026-12-24 — Polish: Disable accidental text selection on tiles & chrome
- Disabled `user-select` and iOS touch callouts globally in `src/styles/app.css` while keeping inputs, textareas, selects, and copyable `.mono-box` codes selectable.

### 2026-12-24 — Step 3 built
- Added `supabase/migrations/003_step3_prompts.sql` (prompt fields on `profiles`, `push_subscriptions` with explicit `authenticated` grants & strict RLS) and `supabase/migrations/004_step3_cron_schedule.sql` (secret-free `pg_cron` + `pg_net` template).
- Built `supabase/functions/kristance-scheduler/index.ts` (Deno Edge Function supporting `test_me`, `hourly_tick`, and 30-day `cleanup` with generic content-free push text and stale `404`/`410` token pruning).
- Built `src/lib/promptSchedule.ts` (pure scheduling/timezone helpers + overnight wrap + low-key 4/day), `src/lib/pushApi.ts`, and `PromptSettingsCard.tsx` inside **You** tab.
- Wired waking hours, one-tap pause/resume bar in `TodayScreen.tsx`, and silent push-token sync in `App.tsx`; updated `public/sw.js` with `tag` support.
- Added `scripts/test-schedule.mjs` (`npm test` now covers crypto, timeline, and schedule).
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Step 2 iPhone upload verified
- Confirmed encrypted 2–4s clip upload, hourly timeline persistence, and local encrypted caching (`1 cached item` in Local Media Cache). Partner verification pending when she wakes up.

### 2026-12-24 — Step 2 built
- Added `supabase/migrations/002_step2_clips.sql`: private `couple-media` encrypted Storage bucket (`application/octet-stream`), `clips` and `clip_reactions` tables, explicit `authenticated` grants, paired-couple RLS, and Realtime publication.
- Built `src/lib/mediaCache.ts` (80 MB LRU encrypted IndexedDB cache), `src/lib/timeline.ts` (date/hour helpers), and `src/lib/clipsApi.ts` (encrypt, upload, cached download/decrypt, reactions, delete with storage cleanup).
- Built `TodayScreen.tsx` (side-by-side hourly timeline, neutral `"busy or asleep"` cards, date nav, live Realtime), `ClipRecorderModal.tsx` (verified 480p 2–4s MP4 capture + optional encrypted caption), and `ClipViewerModal.tsx` (playback, emoji + voice-note reactions, save to iPhone, delete).
- Wired `TodayScreen` into `App.tsx`, added Local Media Cache controls to `SettingsScreen.tsx` (**You** tab), and added `scripts/test-timeline.mjs` (`npm test`).
- Updated `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md`.

### 2026-12-24 — Step 1 confirmed on both iPhones
- Both phones signed in, paired long-distance, and exchanged real-time end-to-end encrypted hellos.

### 2026-12-23 — Step 1 fix: Explicit Postgres table grants (42501)
- Added least-privilege `GRANT` statements for `authenticated` on `profiles`, `couples`, `encrypted_pings`, and `my_couple_id()` in `supabase/migrations/001_step1_auth_pairing.sql` to fix `permission denied for table profiles (code: 42501)` on newer Supabase projects.

### 2026-12-23 — Step 1 fix: Unwrap Supabase error objects
- Added `formatError()` in `src/lib/supabase.ts` so plain Supabase `PostgrestError` objects (`{ message, code }`) display their real message and code instead of generic fallback text.

### 2026-12-23 — Step 1 fix: Profile loading race & error handling
- Removed the duplicate `profiles.upsert` in `AuthScreen.tsx` (passing `display_name` and `timezone` via `signUp` metadata) so `App.tsx` is the single place that loads/creates the profile with `{ onConflict: 'id' }`.
- Surfaced Supabase profile/couple fetch errors clearly with **Try Again** and **Sign Out** buttons (plus a migration reminder when `profiles` is missing), fixing the stuck `"Loading your profile..."` state.

### 2026-12-23 — Step 1 polish: Native iPhone app shell
- Locked viewport to `100dvh` (`overflow: hidden`, `overscroll-behavior: none`), added `maximum-scale=1` and `16px` input font-size to prevent iOS focus zoom.
- Added frosted-glass fixed top bar (`.ios-topbar`), inner-only scroll area (`.ios-content`), and Instagram-style 5-tab bottom bar (`BottomTabBar.tsx`: **Today · OOTD · Pets · Visit · You**).
- Refactored `App.tsx`, `HomeScreen`, `SettingsScreen` (now the **You** tab when paired), `AuthScreen`, `PairingScreen`, `RecoveryRestoreScreen`, `SetupMissingCard`, and `HardwareCheckScreen` into the fixed app shell; added compact `TabPlaceholder` views for upcoming Steps 4–5 tabs.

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
