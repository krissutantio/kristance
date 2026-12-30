# Kristance Idea Bank

A saved backlog of brainstormed UI/UX polish, emotional moments, and feature enhancements — ready to build one cozy wave at a time.

---

## Wave A — Signature Visual World & 3D Globe *(Done ✅)*
- **Theme Picker (Tiff's Favorites):** `Midnight Navy` *(default)*, `Forest Pine`, `Linen & Rose`, and `Blush & Velvet` — full Light & Dark Mode palettes + matching `<meta name="theme-color">` and map/globe colors.
- **Romantic Editorial Typography:** Self-hosted `Fraunces` (warm serif display titles) + `Caveat` (handwritten notes, captions, sticky notes, speech bubbles) bundled locally so fonts work offline.
- **Dynamic Gliding Motion:** Spring-physics `layoutId` gliding active pills across the bottom dock (`BottomTabBar`) and every segmented control (`GlidingTabs`).
- **Subtle Atmospheric Glow:** Soft theme-matched ambient gradient breathing across the top of the app shell.
- **Optional Cozy UI Sound Effects:** Lightweight Web Audio API synth (zero audio files) for gentle plushie pops, reveal chimes, and wheel spin ticks — toggleable in **You → Appearance & Sound**.
- **Interactive 3D Spinning Globe (`cobe`):** 5 KB WebGL globe inside **Visit → Map** with theme-matched glowing continents, `Us` / `Visited` / `Dream` markers, smooth drag-to-spin, gentle idle rotation, and auto-spin to any selected pin (`3D Globe | 2D Map` toggle).

---

## Wave B — Today & Emotional Moments *(Done ✅)*
- **Live Sky & Weather Backdrop behind Partner Pulse:** Reflect Tiff's real-time sky gradient (sunrise peach, golden hour, rainy shimmer, snowy drift, twinkling midnight stars) directly behind her clock and °F temperature.
- **Sealed Wax-Seal Envelope for Daily Question:** Hidden partner answer rests inside a folded cream/navy envelope with a wax seal that visibly breaks open with confetti when both reply.
- **Double-Tap Heart Bursts & Plushie Sticker Reactions on Clips:** Double-tap any clip to burst floating hearts; add custom mini plushie reactions (*Rogers cheering, Ellie blushing, Miffy waving*).
- **Angled Pastel Sticky-Note Doodles with Stamps:** Pin doodles like real tilted sticky notes with optional stamps (hearts, stars, flowers, mini plushie marks).

---

## Wave C — OOTD & Together Keepsakes *(Done ✅)*
- **Polaroid OOTD Cards & Developing Fade:** Slight organic tilt (`-1.1° / +1.1°`), `--paper-chin` Polaroid bottom margin with `Caveat` handwritten caption, subtle blur-to-crisp "developing" reveal, and couple fit tags (*"Obsessed"*, *"Stealing that hoodie"*, *"10/10 fit"*).
- **Photo Calendar Mosaic:** *Adapted to `DESIGN.md` invariant #4* — keeps the shared swipe-down `<DatePickerModal>` (gold dots for favorites, no separate Calendar sub-tab).
- **Vintage Boarding-Pass Visit Countdown:** Styled keepsake ticket (`LAX ✈ NYC`, miles apart from manual weather cities, perforated tear edge with ticket notches, and flight progress bar since date was set).
- **Watch Queue Slot-Machine Reel & Tonight's Date Night Pin:** Rapid decelerating title shuffle with cozy audio ticks when spinning **Pick for us** / **Spin Again**, plus a `localStorage`-pinned **Tonight's Pick** card for the day.
- **Optional Street-Level Vector Map (`MapLibre GL` + `OpenFreeMap`):** *Optional future enhancement* — free, zero-API-key zoom down to exact neighborhoods/streets alongside the 3D `cobe` globe.

---

## Wave D — Plushie Room & Native iOS Craft *(Done ✅)*
- **Drag-and-Drop Plushies:** Pick up any of the 10 kids and drop them onto the window seat, couch, cozy rug, or floor (with zone indicator pill, snap settle, and temporary stay-put timer).
- **10-Kid Group Photo Polaroid Export:** One tap lines everyone up in their current outfits & room theme for a high-res `1080×1260` Polaroid PNG export with editable `Caveat` caption.
- **Expressive Cozy Physics & Contextual Dialogue:** Squish-and-stretch cuddle bounce, cookie-munch animation & crumb sparkle, pastel sleep masks with tiny crescent moons during quiet hours, and speech bubbles referencing your real visit countdown (*"Only 4 days till we see Tiff!"*).
- **Weekly Cozy Cup Trophy Celebration:** Floating golden crown on the current leader plus a last-week champion banner with once-per-week confetti reveal and **Cheer** button.
- **Micro-Delight Libraries:** *Optional future polish* — `Vaul` / `Sonner` / `Embla Carousel` if desired later.

---

## Wave E — Remaining Roadmap Features *(Done ✅)*
- **Keepsake Visit Video:** Turn clips and moments from a visit together into a saveable highlight reel.
- **Open-When Capsules:** Encrypted letters and photos sealed until a chosen date or moment (*"Open when you miss me"*, *"Open on our anniversary"*).

---

## Living World Roadmap (Waves F–I)

Synthesized from the 6 core liveliness & engagement audits (autonomous plushie life, live presence & stigmergy, 12-hour timezone coherence, 2-second play vs. archival weight, tactile sensory life, and cross-tab flow).

### Wave F — Broken Controls, Warm Expressive Pushes, Sensory Life & 12-Hour Timezone Coherence *(Done ✅)*
- **Broken File Pickers & Shelf Polaroid Upload:** Move the Shelf Polaroid `<input type="file">` out of the conditional `Decor` sub-tab so `"Choose Different Photo"` works everywhere, swap `display: none` / `hidden` file inputs for `.sr-only-file-input`, reset `.value = ''` on pick, revoke leaked blob URLs, and render errors inside the Shelf Polaroid sheet.
- **Warm, Expressive, Privacy-Safe Push Notifications:** Send warm whitelisted preset wording (`"Tiff is missing you ♥"`, `"Tiff sent hugs back ♥"`, etc.) while keeping all user text, notes, captions, and media strictly `AES-GCM-256` encrypted. Add unique tags + `renotify: true`, decouple `prompts_paused` from partner activity alerts, shorten check-in push cooldown to 5 min, and expose an optional encrypted custom note on Gentle Check-Ins.
- **12-Hour Timezone Coherence & Zero-Guilt Streaks:** Shared canonical couple date (`getSharedCoupleDate`) for Daily Question, Daily Tasks/Streak, and Daily Treat Basket; rolling 24h UTC window for Both-Posted bonus; 14h Check-In freshness window; 1-day soft grace cushion on streaks; cross-midnight OOTD visibility + live `ootd_posts` Realtime on `TodayScreen`.
- **Tactile Sensory Life & Motion Fixes:** Expand `cozyAudio.ts` (`playCozyHeartbeat`, `playCozyShutter`, `playCozyPaperFlip`, `playCozySparkle` + first-touch iOS PWA silent unlock) across silent couple rituals; theme-aware `confetti.ts`; add missing `@keyframes shimmerSlide`; smooth primary tab lift transitions in `App.tsx`.
- **Hidden Bugs:** Isolate single-kid feed munch animation (`PetsScreen` / `PlushieRoomScene`), flush pending weekly cuddles on tab leave/purchase, use local departure date for flight refresh (`VisitScreen`), sync `visit_todos` offline cache, decrypt `filteredDoodles` + add Realtime in `MemoriesScreen`, open Journal's `"Answer to unseal"` on that exact `dateStr`, and persist `"Pause all prompts"` immediately (`PromptSettingsCard` + `computeTomorrowWakeIso`).

### Wave G — Live Presence, Partner Footprints (Stigmergy) & 1-Tap Play *(Done ✅)*
- **Live Presence & Broadcast (`Supabase Free Plan`):** `"Tiff is here right now"` breathing pill via Realtime Presence + ephemeral 1-tap Heart Wave / Poke floating across both screens via Broadcast.
- **Dynamic `Today` & 1-Tap Warmth:** Surface 1-tap partner warmth directly on `Today`; dynamically elevate fresh check-ins, unsealed Daily Qs, or `< 3d` visit countdowns.
- **Shared Authorship & Synced Picks:** Sync Watch Queue `"Tonight's Pick"` across both phones + push notification; show `Added by / Checked by` badges on Visit Checklist & Memory Map; subtle partner-activity cues on `BottomTabBar`.
- **Close Dead-End Loops:** Add reactions on unsealed Daily Q answers, Doodles, and Memory Map pins; `"Doodle Back"` reply layer; reply-with-clip for offset timezones.

### Wave H — Living Plushie Ecosystem (Smart Objects, Off-Screen Stories & Room Footprints) *(Done ✅)*
- **Synced Placements & Room Activity Feed:** Persist plushie placements and a rolling Room Activity Feed (*"Kris tucked Rogers by the stove · 12m ago"*) inside `pet_state` JSONB (zero SQL migrations).
- **Personalities & Smart Objects:** Distinct kid personalities, decor-driven behaviors across all 14 props (gathering by stove/fireplace, napping on beanbag, dancing by record player, watching live Open-Meteo weather out the window, greeting neighbors), and off-screen *"While You Were Away"* micro-stories.
- **Deeper Tactile Care & True Cross-App Cameos:** Continuous rub/stroke cuddle gesture in Close-Up, distinct hungry vs. zoomies animations, physical Weekly Cozy Cup trophy in the room, real heart-granting `PlushieCameo`, and equipped outfits on all 10 clip reaction stickers.

### Wave I — Living Atmosphere, Decluttered Chrome & Wave E Keepsakes *(Done ✅)*
- **Atmospheric Shell & Resume Resilience:** Subtle time-of-day shell atmosphere across the app + `visibilitychange` / `online` resume re-fetch across every tab.
- **Flattened Chrome:** Reduced nested `<GlidingTabs>` stacking in `Memories` & `Together`.
- **Wave E Keepsakes:** Shipped **Open-When Capsules** (zero SQL migrations via `public.encrypted_pings`) and **Keepsake Visit Video** (100% client-side E2EE highlight reel builder, live preview & canvas export).
