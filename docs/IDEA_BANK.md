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

## Wave D — Plushie Room & Native iOS Craft
- **Drag-and-Drop Plushies:** Pick up any of the 10 kids and drop them onto the couch, rug, or window seat.
- **10-Kid Group Photo Polaroid Export:** One tap lines everyone up in their current outfits for a cute saveable keepsake image.
- **Expressive Cozy Physics & Contextual Dialogue:** Squish-and-stretch cuddle bounce, cookie-munch animation, tiny sleep masks during quiet hours, and occasional speech bubbles referencing your real visit countdown (*"Only 4 days till we see Tiff!"*).
- **Weekly Cozy Cup Trophy Celebration:** Floating crown over the current leader and a Monday trophy banner crowning last week's champ.
- **Micro-Delight Libraries:** `Vaul` (iOS drawers that scale the background back), `Sonner` (stacked swipeable toasts), `Embla Carousel` (smooth momentum swipe decks for OOTD Polaroids and Daily Q journal).

---

## Wave E — Remaining Roadmap Features
- **Keepsake Visit Video:** Turn clips and moments from a visit together into a saveable highlight reel.
- **Open-When Capsules:** Encrypted letters, photos, or voice memos sealed until a chosen date or moment (*"Open when you miss me"*, *"Open on our anniversary"*).
