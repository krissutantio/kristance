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
- Accidental text selection and iOS long-press callouts are disabled globally (`user-select: none`), except inside `input`, `textarea`, `select`, `.mono-box`, and `.selectable`.

- **Native vlog camera (`src/components/ClipRecorderModal.tsx`):** Floating circular **Flash** and **Flip** buttons + centered circular shutter button that morphs into a stop square while recording. Selfie mode provides a warm-white **Front Screen Flash** OLED glow frame; rear mode attempts WebKit `torch` constraints via `applyConstraints()` with automatic cleanup and a calm fallback note if Safari does not expose the rear LED torch on that camera.

## 4-Tab Ritual Shell & Wave C Architecture

- **4-tab shell (`src/App.tsx`, `BottomTabBar.tsx`, `MemoriesScreen.tsx`):** Bottom dock holds `Today` · `Plushies` · `Together` (`Next Visit` | `Watch & Listen`) · `Memories` (`Map` | `Outfits` | `Doodles` | `Journal`), with top-right Trophy **Stats** (`StatsSheetModal`) and **Profile Avatar** (`SettingsScreen`). `TodayScreen` stays mounted across tab switches to keep Realtime channels and decrypted blobs warm.
- **Wave C (`OotdScreen.tsx`, `OotdViewerModal.tsx`, `VisitScreen.tsx`, `WatchQueuePanel.tsx`, `src/lib/visitOotd.ts`):**
  - Polaroid OOTD cards (`--paper-chin`, `--shadow-polaroid`, subtle tilt, `Caveat` captions, blur-to-crisp developing fade) and couple fit-tag quick notes (no extra Calendar sub-tab; keeps shared `<DatePickerModal>`).
  - Boarding-pass route strip inside `.hero-ticket` using `deriveCityCode()` (overridden by optional E2EE flight airport codes) + manual weather coordinates (`haversineMiles`, zero GPS) + `computeVisitProgress()` flight bar and notched perforated divider. Optional flight details (`airline`, `flightNumber`, dep/arr local times, terminal, gate, live status) live encrypted inside `couples.visit_title_ciphertext` (`src/lib/flightDetails.ts`, zero SQL migrations) with a JWT-protected `flight_lookup` action in `supabase/functions/kristance-scheduler/index.ts` supporting `AERODATABOX_APIMARKET_KEY`, `AERODATABOX_RAPIDAPI_KEY`, and `AVIATIONSTACK_API_KEY`.
  - Decelerating Watch Queue slot-machine reel with `playCozyTick()` + `playCozyChime()`, reduced-motion bypass, and daily `localStorage`-pinned **Tonight's Pick**.
- **Wave D (`src/lib/plushieRoom.ts`, `src/lib/plushiePolaroid.ts`, `PlushieGroupPhotoModal.tsx`, `PlushieRoomScene.tsx`, `PlushieArt.tsx`, `WeeklyCompetitionCard.tsx`):** Pointer drag-and-drop with `resolveRoomDropSpot()` zone snapping (`window`, `couch`, `rug`, `floor`), squish-and-stretch cuddle & cookie-munch animations, quiet-hours sleep mask SVG overlay, contextual visit-countdown dialogue, 1-tap standalone SVG → `1080×1260` Polaroid PNG export, and Weekly Cozy Cup leader crown + once-per-week champion banner.

## Wave B architecture: Today & Emotional Moments + iOS Status Bar Sync

- `index.html`, `public/manifest.webmanifest`, `src/lib/theme.ts`, `src/styles/app.css`: Removes static `manifest.background_color` and `<meta name="theme-color">` so iOS 26 standalone PWAs use live DOM background sampling instead of locking onto the launch `#0b1324` hex; updates `html`, `body`, and a top-edge `#ios-statusbar-probe` strip synchronously on every theme/OS change alongside solid `var(--bg)` on `.ios-topbar`.
- `src/components/StatsSheetModal.tsx`, `src/App.tsx`, `src/components/SettingsScreen.tsx`: Slim borderless single-row `.ios-topbar` with a 1-tap Trophy **Stats** button opening `StatsSheetModal` (Weekly Cozy Cup + Both-Partner Daily Streak, also linked under `You → Us`).
- `src/components/PlushieCameo.tsx`: Lightweight interactive cameo component that rotates through `PLUSHIE_ROSTER`, pulls each kid's real equipped outfit from `offlineCache` (`pet_state`), and delivers context-aware quips + heart bursts across `MomentDeck`, `OotdScreen`, `VisitScreen`, and `SettingsScreen`.
- `src/components/OotdViewerModal.tsx`: Full-screen dark editorial lightbox sharing the Story viewer's pull-down/left-edge swipe-back physics, double-tap heart burst, Star toggle, `⋯` Save/Delete menu, **Reactions & Notes** drawer, and bottom compliment dock.
- `src/components/DatePickerModal.tsx`: Bottom frosted calendar sheet triggered by tapping Today's date label, querying recorded clip timestamps for the visible month (cached per month in `offlineCache`) to show activity dots.
- `src/components/IosSheet.tsx`: Native spring pull-down dismissal plus left-edge horizontal slide-to-go-back (`clientX <= 36`, skipping `<canvas>` touches).
- `src/lib/pulse.ts` & `src/components/PartnerPulseStrip.tsx`: `getPartnerSkyMood()` maps partner local hour + WMO weather codes to `sunrise | day | golden | rain | snow | night` ambient CSS effects.
- `src/components/DailyQuestionFlyer.tsx` & `src/components/DailyQuestionSheetModal.tsx`: Floating heart-sealed SVG envelope flies in on Today when the Daily Question is waiting; sheet displays a folded wax-seal envelope (`ready` / `waiting`), spring unfurl reveal, and `GlidingTabs`.
- `src/lib/reactions.ts`, `src/components/ClipViewerModal.tsx`, `src/components/MomentDeck.tsx`, `src/components/DailyVlogPlayerModal.tsx`: Collapsed cards handle double-tap heart bursts, a bottom-right quick-react popover, and a tappable reactions/replies pill. `DailyVlogPlayerModal` is now a thin wrapper over the unified `ClipViewerModal` Story engine featuring 3-clip parallel pre-decryption, spelled-out date headers (`formatSpelledOutDate`), 60fps `requestAnimationFrame` `scaleX` progress bars, hold-to-pause / release-to-resume, edge-tap prev/next in playlist mode, pull-down & left-edge swipe dismissal, `⋯` Save/Delete menu, bottom Reply & Reaction Dock, and a **Reactions & Replies** drawer. Encrypted text replies (`reply:<text>`, max 240 chars) and plushie stickers live inside existing `clip_reactions.emoji_ciphertext` (zero SQL migrations).
- `src/lib/doodle.ts`, `src/components/DoodleCanvas.tsx`, `src/components/DoodleSheetModal.tsx`: Vector stamp layer (`heart | star | sparkle | flower | paw`, max 30, rendered identically in toolbar via `DoodleStampPreview`, on canvas, and in 1080px PNG export), z-order-interleaved strokes & stamps (`order` / `isEraser` fields, backwards-compatible), **Pixel Erase** + **Object Erase** (`findTopHitObject` point-to-segment/radius hit-testing) with snapshot Undo, and a redesigned **swipe-to-peek sticky-note stack** on the Board tab driven by live `useTransform` motion values.

## Wave A visual world architecture: Themes, Fonts, Motion, Audio & 3D Globe

- `src/lib/theme.ts` & `src/styles/tokens.css`: Multi-theme engine supporting `navy` (*Midnight Navy*, default), `forest` (*Forest Pine*), `linen` (*Linen & Rose*), and `blush` (*Blush & Velvet*), persisting locally per phone in `localStorage` (`kristance_theme`), syncing `<meta name="theme-color">` and broadcasting `kristance-theme-change` events to the 3D globe. All `--primary`-filled controls use `--on-primary` for WCAG-safe Light/Dark contrast.
- `src/main.tsx`: Self-hosts `@fontsource/fraunces` (display serif) and `@fontsource/caveat` (handwritten notes) offline before applying the saved theme.
- `src/components/GlidingTabs.tsx` & `src/components/BottomTabBar.tsx`: Shared `motion` `layoutId` spring-gliding active pills across the bottom dock and every segmented tab bar.
- `src/lib/cozyAudio.ts`: Procedural Web Audio API micro-sound engine (zero external audio files, iOS-safe lazy `AudioContext`, toggleable in **You → Appearance & Sound**).
- `src/components/MemoryMapGlobe.tsx`: Interactive `cobe` v2.2.1 WebGL 3D globe with glowing 3D home-city arc, theme-synced continents & markers, drag momentum, reduced-motion guard, smooth rotation to any tapped pin, and automatic WebGL fallback to the 2D SVG atlas.

## V2 Step 7 architecture: Per-Partner Interaction Counter & Weekly Cozy Cup

- `supabase/migrations/017_v2_weekly_competition.sql`: Creates `public.partner_weekly_stats` (composite PK `(couple_id, week_key, user_id)` using UTC Monday `YYYY-MM-DD` keys) and `security invoker` RPC `increment_weekly_stat(...)` with explicit `authenticated` + `service_role` grants, self-write RLS (`user_id = auth.uid()`), paired-couple reads, and Realtime sync.
- `src/lib/weeklyStats.ts` & `src/lib/weeklyStatsApi.ts`: Pure UTC week math, weighted scoring (cuddles capped at 100 pts/week while raw counts stay unlimited), head-to-head percentage split, completed-week crown calculation, and non-blocking `trackWeeklyStat()` helper wired across `PetsScreen`, `TodayScreen`, and `OotdScreen`.
- `src/components/WeeklyCompetitionCard.tsx`: Rendered atop **Pets → Stats** with `This Week | Last Week | All Time` toggle, Two-Tone tug-of-war bar, all-time crown counts, last week's champ callout, hairline-divided 7-category breakdown, and optimistic live cuddle bumping.

## V2 Step 6 (Idea #3) architecture: Shared Watch / Listen Queue

- `supabase/migrations/016_v2_watch_queue.sql`: Creates `public.watch_queue_items` (`media_type`: `'movie' | 'show' | 'music' | 'podcast' | 'video'`, `status`: `'queued' | 'in_progress' | 'done'`, encrypted `payload_ciphertext` + `payload_iv` holding title, note, sanitized link, platform, episode/progress, and per-partner 1–5 star ratings) with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.
- `src/lib/watchQueue.ts` & `src/lib/watchQueueApi.ts`: URL sanitization (`http:`/`https:` only), platform auto-detection, encrypted CRUD, `sortWatchQueueItems` (`in_progress` pinned first), `pickRandomQueueItem` date-night randomizer, and generic `'watch_queue'` partner push alert (already deployed in `kristance-scheduler`).
- `src/components/WatchQueuePanel.tsx`: Integrated inside `VisitScreen.tsx` via `Countdown | Map | Queue` `.segmented-3` switcher. Hairline-divided rows with color-coded media badges, **Pick for Us** spotlight banner, expandable inline detail drawer (link launch, status stepper, 1–5 star ratings, 2-tap delete), offline caching, and Realtime updates.

## V2 Step 5 (Idea #4) architecture: Private Encrypted Memory Map

- `supabase/migrations/015_v2_memory_map.sql`: Creates `public.memory_pins` (`kind`: `'visited' | 'dream'`, encrypted `payload_ciphertext` + `payload_iv` covering place name, city, country, coordinates, structured `dateIso`/legacy `date`, note, and optional encrypted keepsake photo metadata) with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.
- `src/lib/weather.ts`: Extends Open-Meteo `searchCities()` results with `city`, `country`, and `countryCode` (zero GPS, zero API key) for clean Country → City A–Z sorting.
- `src/lib/memoryMap.ts` & `src/lib/memoryMapApi.ts`: Equirectangular projection (`lat: 82..-62`), Haversine distance, curved flight-arc builder, `inferCountryAndCity`, structured `buildDateIso` / `parseDateIsoParts` / `formatPinDate`, `sortMemoryPins` (`timeline`, `recent`, `az` Country→City), `groupPinsByCountry`, and encrypted keepsake photo helpers (`uploadMemoryPinPhoto` compressing to `<= 1080px` JPEG with `upsert: false` to `{coupleId}/memory/{photoId}.enc`, `removeMemoryPinPhoto`, and automatic cleanup on replace/delete — zero SQL migrations or new storage policies required).
- `src/components/MemoryMapCanvas.tsx`: Offline stylized SVG world atlas driven by Light/Dark semantic tokens (`--map-*`), drag-vs-tap gating, generous invisible thumb hit targets on pins, strictly non-clickable sky-blue home markers (`pointer-events: none`), pan/zoom/region pills.
- `src/components/MemoryMapPanel.tsx`: Integrated inside `VisitScreen.tsx` via `Countdown | Memory Map` toggle. Pairs the map card with an animated inline **Pin Spotlight Card** (note/description first, optional encrypted keepsake photo + Save/Lightbox, 2-tap Delete) and a hairline-divided **Places Directory** (`All | Visited | Dream`, `Timeline | Recent | A–Z` with Country headers, `42×42px` thumbnails, and background `warmMediaCache`).

## V2 Step 4 (Idea #2) architecture: Encrypted Doodle Board

- `supabase/migrations/014_v2_doodles.sql`: Creates `public.doodles` (`payload_ciphertext`, `payload_iv`, `is_favorite`, `expires_at` 30-day TTL for non-favorites) with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime publication.
- `src/lib/doodle.ts` & `src/lib/doodleApi.ts`: Vector stroke codec (normalized `0..1000` integer coords, `MAX_DOODLE_POINTS = 2500`, 4 paper tints, 6 inks, 3 brush sizes, optional 100-char sticky note), encrypted save with `AES-GCM-256`, and generic `'doodle'` push notification.
- `src/components/DoodleCanvas.tsx` & `src/components/DoodleSheetModal.tsx`: DPR-sharp HTML5 Canvas renderer with quadratic Bézier smoothing, Pointer Events (`touch-action: none`), offscreen 1080px PNG export via `saveBlobToDevice()`, and `Draw | Board` swipe-down `<IosSheet>` launched from a compact 3rd pill in `TodayScreen`'s glance row.
- `supabase/functions/kristance-scheduler/index.ts`: Added generic `'doodle'`, `'watch_queue'`, and `'memory_map'` push events plus cleanup of expired non-favorite doodles.

## V2 Phase B architecture: Interactive Cozy Care Plushie Room

- `supabase/migrations/012_v2_cozy_care_upgrades.sql`: Adds `hearts_count`, `total_hearts_earned`, `care_upgrades` (JSONB level map), and `last_hearts_collected_at` on `public.pet_state` with explicit least-privilege grants for `authenticated` and `service_role`.
- **Two-currency economy (`src/lib/petLogic.ts`):**
  - **Hearts (❤️):** Earned by cuddling kids, popping floating `❤️` request bubbles, feeding snacks, and passive *Music Box* generation while away (12-hour cap). Spent on 5 Cookie-Clicker-style upgrades (`soft_paws`, `cozy_blanket`, `snack_crumb_joy`, `lullaby_box`, `snuggle_pile`).
  - **Snacks (🍪):** Earned from real-world couple moments (hourly clips `+3` + `+5` both-posted bonus, once-a-day OOTD `+4`, Daily Question `+4`) plus a free once-a-day **Daily Treat Basket (`+10 🍪`)** protected by `pet_reward_claims`. Each kid has a **3-bar multi-level tummy meter** (`0/3 Hungry` → `1/3 Peckish` → `2/3 Happy` → `3/3 Full`, decaying 1 bar every 6 hours, backwards-compatible with legacy ISO timestamps inside `pet_state.kid_fed_at`). Feeding adds `+1` bar per kid (`1 🍪` each, prioritizing hungriest kids first).
- `supabase/migrations/013_v2_kid_fullness.sql`: Adds `kid_fed_at` (JSONB per-kid timestamps) and `last_treat_basket_date` on `public.pet_state` with explicit grants for `authenticated` and `service_role`.
- `src/lib/petApi.ts`: Adds batched `recordPlushieCare`, atomic `buyCareUpgrade` (folding any pending optimistic tap deltas before deducting), `collectAwayHearts`, and snack feeding Heart rewards.
- `src/components/PlushieRoomScene.tsx`: Autonomous roaming engine (personal-space checks, facing flip isolated from bubbles/popups, z-index depth sorting by `y`), floating `❤️` / `🍪` request bubbles (max 3 active), rising `+N ❤️` heart popups, and matched `360×272` backdrop SVG preventing edge cropping on narrow iPhones.

## Wave I architecture: Living Atmosphere, Resume Resilience, Open-When Capsules & Keepsake Visit Video

- **Time-of-Day Shell Atmosphere (`src/lib/theme.ts`, `src/App.tsx`, `src/styles/app.css`):** `getTimeOfDayAtmosphere()` maps local hour into `morning | day | golden | night` on `.ios-app[data-tod]`. The radial `color-mix()` wash lives in `.ios-app::before` strictly below `.ios-topbar` (`top: calc(env(safe-area-inset-top) + 48px)`) so `#ios-statusbar-probe`, `html`, `body`, and `.ios-topbar` remain solid `var(--bg)` for iOS 26 status-bar sampling.
- **Resume Resilience (`src/lib/useResumeRefresh.ts`):** Debounced `visibilitychange` + `online` hook re-fetches stale tab data automatically when returning from background or airplane mode across `OotdScreen`, `PetsScreen`, `WatchQueuePanel`, `MemoryMapPanel`, `VisitScreen`, and `MemoriesScreen`.
- **Open-When Capsules (`src/lib/capsules.ts`, `src/lib/capsulesApi.ts`, `src/components/CapsulesPanel.tsx`):** Zero-SQL-migration E2EE letters with optional time-locks and keepsake photos stored in the existing, never-pruned `public.encrypted_pings` table (`{coupleId}/capsules/{uuid}.enc` in `couple-media`), paired-couple RLS safe. Opened state merges `localStorage` with `pet_state.plushie_outfits._opened_capsules`. Added whitelisted `'capsule'` partner push event in `promptSchedule.ts` and `supabase/functions/kristance-scheduler/index.ts`.
- **Keepsake Visit Video (`src/lib/keepsakeReel.ts`, `src/components/KeepsakeReelModal.tsx`, `src/lib/clipsApi.ts`):** Pure client-side highlight reel pipeline (`fetchClipsInDateRange` → decrypt → toggleable selection up to 30 clips → live **Preview Reel** or offscreen `480×640` `<canvas>` + `captureStream(24)` + optional Web Audio mix → `MediaRecorder` → `saveBlobToDevice()`). Zero server video processing or cost.

## V2 Step 3 architecture: Immersive Plushie Room

- `supabase/migrations/011_v2_plushie_room.sql`: Adds `room_theme`, `unlocked_themes`, `room_decor`, `unlocked_decor`, and `total_pets` on `public.pet_state` with explicit least-privilege grants for `authenticated` and `service_role`.
- `src/lib/petLogic.ts`: Adds 7 cozy room themes (`ROOM_THEMES`, including *Midnight Observatory*, *Rainy Day Cabin*, *Picnic Meadow*), 14 toggleable/purchasable props (`ROOM_DECOR_ITEMS`), 26 outfits (`PET_OUTFITS`, dual-currency `snacks` + `hearts` unlocks), custom E2EE Polaroid Shelf metadata (`_shelf_polaroid` inside `plushie_outfits`), 30 personality quips across all 10 kids (`PLUSHIE_QUIPS` + `pickPlushieQuip`), live `getTimeOfDayBucket()` window sky mapper, and pure dual-currency purchase/toggle validators (`computeShopPurchase`, `computeThemePurchase`, `computeDecorPurchase`, `toggleActiveDecor`).
- `src/lib/petApi.ts`: Adds `buyRoomTheme`, `selectRoomTheme`, `buyRoomDecor`, `toggleRoomDecorItem`, and `recordPlushiePets` (debounced 1.4s in `PetsScreen` so rapid petting feels instant with minimal DB writes).
- `src/components/PlushieRoomScene.tsx`: Layered SVG room backdrop (time-of-day window sky, fairy lights, Polaroid shelf, turntable, monstera plant, bench, woven rug, two-mug tea table), 2-row 10-plushie layout with individual outfits, tap-to-pet hops + hearts + speech bubble, staggered group feeding bounce, suitcase packing prop, peaceful dim nap state, and `All 10` / `Close-Up` view toggle.
- `src/components/PetsScreen.tsx`: Pairs the live room card with a 3-tab panel switcher (`Wardrobe` · `Room Decor` · `Streak`).

## V2 Step 2 architecture: Daily Question (Blind Reveal & Journal)

- `supabase/migrations/010_v2_daily_question.sql`: Creates `public.daily_question_answers` (`unique (couple_id, question_date, user_id)`) with explicit `authenticated` + `service_role` grants, strict paired-couple RLS, owner-only `INSERT`/`UPDATE`/`DELETE`, and Realtime publication.
- `src/lib/dailyQuestion.ts`: 60 curated unique couple prompts across 5 categories (`Playful`, `Cozy`, `Memories`, `Future`, `Appreciation`), deterministic FNV-1a daily picker (`pickDailyQuestion(date, coupleId)`), strict blind-reveal helper (`computeDailyQuestionState`), and anti-cheat claim key (`daily_q:${date}`).
- `src/lib/dailyQuestionApi.ts` & `src/lib/petApi.ts`: Encrypted upsert (`AES-GCM-256`), fires generic `'daily_question'` partner push, and awards **+2 Cozy Snacks** once per day when both answer (`awardDailyQuestionBothAnswered` via `pet_reward_claims`).
- UI: `DailyQuestionStrip.tsx` (compact card below Partner Pulse on **Today**) and `DailyQuestionSheetModal.tsx` (native swipe-down `<IosSheet>` with `Today | Journal` tabs; **only decrypts partner's answer when both partners have replied for that date**).

## V2 Step 1 architecture: Partner Pulse & Gentle Check-Ins

- `supabase/migrations/009_v2_pulse_checkins.sql`: Extends `public.profiles` with coarse manual-city weather (`weather_city`, `weather_lat`, `weather_lon`, `temp_unit` defaulting to `'F'`), encrypted cozy status (`status_ciphertext`, `status_iv`, `status_updated_at`), and `last_checkin_push_at`. Creates `public.partner_checkins` (encrypted payload JSON, explicit `authenticated` + `service_role` grants, paired-couple RLS, Realtime publication).
- `src/lib/weather.ts`: Free, zero-key, zero-GPS **Open-Meteo** geocoding + current weather client with 30-minute fresh / 3-hour offline stale caching via `offlineCache`.
- `src/lib/pulse.ts` & `src/lib/pulseApi.ts`: Pure helpers (temperature formatting defaulting to **°F**, WMO day/night mapping, 12h status expiry, 4h check-in highlight, 30m push cooldown, partner local clock & quiet hours) and encrypted Supabase API calls.
- `supabase/functions/kristance-scheduler/index.ts`: Added `'check_in'` to `notify_partner` (generic text only, server-side 30-minute cooldown using `last_checkin_push_at`, respects pause/waking hours) and 30-day pruning for `partner_checkins`.
- UI: `PartnerPulseStrip.tsx` (compact strip atop **Today**), `PulseSheetModal.tsx` (swipe-down `<IosSheet>` with one-tap reply, 5 check-in pills, and cozy status editor), and `WeatherCityCard.tsx` (manual city picker + `°F / °C` toggle in **You**).
- `App.tsx`: Subscribes to Realtime `UPDATE` events on `public.profiles` (`couple_id=eq.${couple.id}`) so status/city changes sync live on both phones.

## Step 6 architecture: daily vlog playback, polish & upkeep

- `src/components/Portal.tsx` — mounts all full-screen modals (`DailyVlogPlayerModal`, `ClipViewerModal`, `ClipRecorderModal`, `OotdViewerModal`, `OotdComposerModal`, `QrScannerModal`) and `.floating-toast` banners directly into `document.body` so they escape `.ios-content`'s iOS WebKit scroll stacking context and sit cleanly above `.ios-topbar` & `.ios-tabbar`.
- `src/components/DailyVlogPlayerModal.tsx` — Instagram-Stories-style full-screen chronological player (`sortClipsChronologically`), segmented progress bar, left/center/right tap zones, swipe-down dismissal, parallel pre-decryption of the next 3 clips, hidden `<video preload="auto">` pre-buffering for the upcoming clip, in-memory decrypted blob LRU cache (`MAX_MEM_BLOBS = 16` in `src/lib/clipsApi.ts`), iOS autoplay fallback (`Tap to Play`), translucent paused resume pill, and auto-exit back to **Today** after the final clip (no replay interstitial).
- `supabase/migrations/007_step6_pet_upgrades.sql` — adds `pet_state.plushie_outfits` (per-kid outfit JSONB map) and tamper-proof `public.pet_reward_claims` (unique `(couple_id, claim_key)`, **no `DELETE` grant for `authenticated`** so deleting & reposting cannot farm snacks, daily task credit, or outfits).
- `supabase/migrations/008_step6_streaks_shop.sql` — adds `daily_tasks` (JSONB 7-day rolling map), `streak_days`, `best_streak_days`, and `last_streak_date` on `pet_state`, re-asserting explicit `authenticated` and `service_role` grants.
- **3-track outfit progression (`src/lib/petLogic.ts`, `src/lib/petApi.ts`, `src/components/PetsScreen.tsx`):**
  - **Both-partner 5-task daily streak:** Each partner completes `1 OOTD + 2 hourly clips + 2 pet feeds` per day (total 5/5 each). When both hit 5/5, the shared streak advances and unlocks exclusive skins at **1d (Rosy Bow Tie), 3d (Cozy Scarf), 5d (Flower Crown), 10d (French Beret), 15d (Gold Crown)**.
  - **Snack Shop:** Spend Cozy Snacks directly on **Knit Beanie (6), Cool Shades (8), Bucket Hat (10), Headphones (14)**.
  - **Activity Milestones:** **Party Hat** (1st clip) and **Tiny Chef Hat** (10× crew feeds).
  - **OOTD once-a-day rule:** Posting an OOTD grants `+2 snacks` and `1/1` daily OOTD task credit strictly once per day per partner (enforced via `pet_reward_claims`).
- `src/components/PlushieArt.tsx` — `PLUSHIE_ANCHORS` gives every plushie custom anatomical coordinates so bow ties, scarves, sunglasses, headphones, and hats fit naturally across all 10 kids (including Bows, Ellie, and Chubs).
- `src/lib/offlineCache.ts` + `warmMediaCache()` (`src/lib/clipsApi.ts`) — lightweight `localStorage` cache storing **encrypted rows only** (kept synced on mutations & Realtime updates) paired with sequential background IndexedDB ciphertext warming in `App.tsx`, `OotdScreen.tsx`, `OotdViewerModal.tsx`, and `TodayScreen.tsx` so favorited OOTDs, today's clips, and the Pets room work reliably offline.
- `vite.config.ts` — splits `react`, `supabase`, and `qr` into dedicated vendor chunks so production builds have zero chunk-size warnings.
- `TodayScreen.tsx`, `OotdScreen.tsx`, `PetsScreen.tsx` — pinned `.floating-toast` reward banners (portaled to `document.body`) with dismiss button.
- `App.tsx` — live `online`/`offline` banner reminding users cached clips still play offline.
- `docs/UPKEEP.md` — plain-English guide covering 7-day Supabase restore, free-tier budgets, recovery codes, and push troubleshooting.

## Step 5 architecture: synced plushie crew & rewards

### Database (`supabase/migrations/006_step5_pet.sql`)
- `public.pet_state`: One row per paired couple (`couple_id`, `featured_plushie` across all 10 plushies, `equipped_outfit`, `unlocked_outfits[]`, `food_count`, `total_fed`, `clip_reward_count`, `last_fed_at`, `last_activity_at`, `last_bonus_date`).
- Explicit least-privilege `GRANT`s for both `authenticated` and `service_role`, strict paired-couple RLS, and Realtime publication.

### Pure logic & artwork
- `src/lib/petLogic.ts` — roster of all 10 stuffed animal kids (`Rogers, Ellie, Chubs, Snowy, Miffy, Ella, Charles, Pammy, Lanabelle, Bows`), 12 cozy wardrobe items, gentle mood calculation (never sick/dead; naps after 24h quiet), progressive suitcase packing (`1` at 8–14d, `2` at 3–7d, `3` at 0–2d), clip rewards (`+2` snacks, outfit every 3rd clip, `+4` extra bonus & outfit when both post same day), and OOTD rewards (`+1` snack + outfit unlock).
- `src/components/PlushieArt.tsx` — custom SVG artwork for every plushie (matched to uploaded photos), sleeping eyes, 11 wearable accessories, and 3-stage `SuitcaseArt`.
- `src/components/PetsScreen.tsx` — live synced room, 5×2 crew picker, feed animation, and wardrobe.
- `OotdViewerModal.tsx` & `ClipViewerModal.tsx` place **Save to iPhone** and **Delete** directly below the media frame (above reactions) so they are visible immediately without scrolling.

## Step 4 architecture: visit countdown, shared list & OOTD (Option B)

### Database (`supabase/migrations/005_step4_visit_ootd.sql`)
- Extended `public.couples` with `next_visit_at`, `visit_title_ciphertext`, and `visit_title_iv`, updated via audited `set_next_visit()` RPC.
- `public.visit_todos`: Encrypted shared checklist items (`text_ciphertext`, `text_iv`, `is_done`, `completed_by`, `completed_at`).
- `public.ootd_posts`: One outfit photo per person per `local_date`, stored encrypted at `{couple_id}/ootd/{id}.enc` inside `couple-media`, with `is_favorite` flag (Option B: `is_favorite = false` expires after 30 days; `is_favorite = true` stays encrypted on the server).
- `public.ootd_reactions`: Encrypted `emoji` and short `note` reactions cascading on post delete.
- Explicit least-privilege `GRANT`s for both `authenticated` and `service_role`, strict paired-couple RLS, and Realtime publication.

### Client compression & UI
- `src/lib/imageCompress.ts` resizes photos to max `1080px` JPEG (`0.78`, falling back to `0.62` if > 220 KB) before encrypting so 100 favorites take only ~15 MB of the 1 GB free tier.
- `VisitScreen.tsx` — live ticking countdown, dual-timezone readout, inline date editor, and real-time encrypted checklist.
- `OotdScreen.tsx`, `OotdComposerModal.tsx`, `OotdViewerModal.tsx` — `Today | Calendar | ★ Favorites` views, cached decrypted thumbnails, emoji + *"wear this when I see you"* quick notes, and Option B favorite toggle.

## Step 3 architecture: hourly prompts, time zones & 30-day cleanup

### Database (`supabase/migrations/003_step3_prompts.sql`)
- Extended `public.profiles` with `wake_hour`, `sleep_hour`, `prompt_mode` (`hourly` | `low_key`), `prompts_paused`, `prompts_paused_until`, and `last_prompted_slot`.
- Added `public.push_subscriptions` (`user_id`, `endpoint`, `p256dh`, `auth`, `user_agent`) with explicit `authenticated` and `service_role` grants and user-scoped RLS (`user_id = auth.uid()`).
- **Supabase grant rule (Steps 1–6):** Newer Supabase projects do not auto-grant privileges on SQL-Editor-created tables; always include explicit least-privilege `GRANT`s for both `authenticated` and `service_role` (when accessed by Edge Functions).

### Edge Function (`supabase/functions/kristance-scheduler/index.ts`)
- Runs on Deno using `npm:@supabase/supabase-js@2` and `npm:web-push@3.6.7`.
- Actions:
  - `test_me`: Authenticated user JWT sends one real APNs test push to the caller's saved device(s).
  - `notify_partner`: Authenticated user JWT sends a **generic, content-free** instant push notification (`new_clip`, `new_ootd`, `clip_reaction`, `ootd_reaction`) strictly to the caller's paired partner, honoring the partner's `prompts_paused`, `prompts_paused_until`, and local waking hours (`wake_hour`–`sleep_hour`).
  - `hourly_tick` (protected by `x-cron-secret`): Evaluates each paired user's **local clock** in `profile.timezone`, waking window (including overnight wrap), low-key 4/day schedule, pause/snooze state, already-posted check, and `last_prompted_slot` dedup. Sends **generic, content-free** prompts only and prunes `404`/`410` stale push tokens.
  - `cleanup` (also runs automatically at 04:00 UTC during `hourly_tick`): Removes expired `clips` (`expires_at <= now()`) plus associated voice-reaction objects from `couple-media` storage and database rows.

### Scheduler (`supabase/migrations/004_step3_cron_schedule.sql`)
- Template enabling `pg_cron` + `pg_net` on Supabase Free to trigger `hourly_tick` every hour at `:00` using placeholders for `project_ref` and `CRON_SECRET`.

### Client helpers & UI
- `src/lib/promptSchedule.ts` — pure timezone, waking-window, low-key, pause/snooze helpers (tested via `scripts/test-schedule.mjs`).
- `src/lib/pushApi.ts` — push subscription upsert/sync and `sendRealTestPush()`.
- `PromptSettingsCard.tsx` — inside **You** tab; enables pushes, sends live test push, picks waking hours, timezone, Hourly vs Low-key, and pause/snooze controls.
- `TodayScreen.tsx` — honors user's waking hours in timeline display and shows a compact one-tap **Prompts are paused · Resume** bar when paused.

## Step 2 architecture: encrypted clips, reactions & local caching

### Storage & database (`supabase/migrations/002_step2_clips.sql`)
- **Private Storage bucket `couple-media`:** Accepts encrypted `application/octet-stream` payloads only (5 MB ceiling per object). Paths follow `{couple_id}/clips/{clip_id}.enc` and `{couple_id}/voices/{reaction_id}.enc`. Storage RLS restricts `SELECT`, `INSERT`, and `DELETE` strictly to paired members of `couple_id`.
- **`public.clips`:** One clip per user per `(local_date, hour_slot)`. Stores ciphertext path, `media_iv`, `mime_type`, `duration_ms`, encrypted `size_bytes`, optional `caption_ciphertext` / `caption_iv`, `recorded_at`, and `expires_at` (`now() + 30 days`).
- **`public.clip_reactions`:** Emoji (`emoji_ciphertext`, `emoji_iv`) and voice-note (`voice_storage_path`, `voice_iv`, `voice_mime_type`, `voice_duration_ms`, `voice_size_bytes`) reactions cascading on clip delete.
- Explicit `GRANT` statements for `authenticated` + strict paired-couple RLS + Realtime publication.

### Client-side encrypted media cache (`src/lib/mediaCache.ts`)
- Dedicated IndexedDB database (`kristance-media-cache`) stores **encrypted** ciphertext bytes (`80 MB` LRU cap), keeping cached clips unreadable at rest while avoiding repeat Supabase Storage downloads (protecting the 5 GB/month free bandwidth cap).
- Decrypts on demand in memory via Web Crypto (`AES-GCM-256`). Uploaders cache their own ciphertext immediately after upload.

### Step 2 UI components
- `TodayScreen.tsx` — date navigation strip, side-by-side 2-column hourly timeline (newest hour first), neutral `"busy or asleep"` cards for missed/quiet hours, live Realtime updates for clips & reactions.
- `ClipRecorderModal.tsx` — full-height iOS modal sheet using verified `Balanced (480p)` preset (~532 KB / 4s MP4), front/back flip, 4s auto-stop, optional encrypted caption.
- `ClipViewerModal.tsx` — full-height iOS viewer sheet with cached decrypt playback, 6 quick emoji reactions, encrypted voice-note recorder/player (up to 15s), **Save to iPhone**, and 2-tap **Delete**.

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

## Warm Privacy-Safe Pushes & Shared Couple Date (Wave F)

- **Push notification privacy model (`supabase/functions/kristance-scheduler/index.ts`, `src/lib/promptSchedule.ts`, `src/lib/pushApi.ts`):** Partner notifications use **whitelisted event + preset enums only** (e.g. `event: 'check_in', detail: 'miss_you'` → `"Tiff is missing you ♥"`). Zero arbitrary plaintext, custom notes, captions, doodles, or media are ever sent through push payloads — all user data stays strictly `AES-GCM-256` encrypted. Partner-initiated warmth bypasses `prompts_paused` (which pauses scheduled `hourly_tick` clip reminders) while continuing to respect partner quiet hours.
- **Canonical shared couple date (`src/lib/timeline.ts`):** `getCoupleSharedDate(tzA, tzB)` / `getCoupleSharedDayUtcBounds()` compute a **symmetric midpoint offset** between both partners' live IANA timezones (shortest arc across the Pacific dateline when span > 12h) rolling over at **3:00 AM midpoint** — used for Daily Questions, shared 5/5 daily streak tasks, the Both-Posted bonus rolling 24h window, OOTD pairing, and the Daily Treat Basket. Works automatically anywhere on Earth (0h–12h apart, half-hour offsets, DST, and travel) with zero SQL migrations and zero GPS tracking.
- **Live Presence & Broadcast (`src/lib/useCouplePresence.ts`, `src/lib/presence.ts`):** Uses a single Supabase Free Plan Realtime channel (`presence-${coupleId}`) for ephemeral online status, current tab indicator, and 1-tap Heart Wave / Poke broadcasts (falling back to rate-limited `quick_nudge` push when partner is offline).
- **Zero-migration E2EE interplay (Wave G):** Watch Queue `"Tonight's Pick"` syncs via `pet_state.plushie_outfits._watch_pick`; Daily Q reactions store inside each partner's own encrypted answer row (`daily_q_update_own`); Doodle & Memory Map reactions store inside their encrypted JSON payloads (`doodles_update_paired_couple` / `memory_pins_update_paired_couple`).
- **Living Plushie Ecosystem (Wave H):** Synced room placements (`_room_spots`, 6h TTL) and rolling room footprints (`_room_log`, max 6 entries) persist inside `pet_state.plushie_outfits` with zero SQL migrations. Smart-object roaming, 10 personalities, live weather window moods, contextual dialogue, and away micro-stories are pure helpers in `src/lib/plushieRoom.ts`.
