---
name: Kristance
description: A warm, private, cozy iPhone Home Screen app for two people in a long-distance relationship.
colors:
  linen-cream: "#fdf8f3"
  pure-paper: "#ffffff"
  oat-surface: "#f8f0e8"
  sand-border: "#ede3d9"
  terracotta-rose: "#d66e63"
  terracotta-deep: "#be5b51"
  blush-tint: "#f7e3da"
  sage-leaf: "#5f8d6e"
  sage-mist: "#e6f0e9"
  honey-amber: "#c98e32"
  honey-cream: "#fbf1df"
  berry-danger: "#b94a48"
  berry-mist: "#f9e6e5"
  espresso-ink: "#2d2420"
  walnut-muted: "#756760"
  cinema-charcoal: "#171210"
typography:
  title-screen:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title-card:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
  input:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0em"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.01em"
  countdown-num:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.02em"
rounded:
  card: "18px"
  media: "14px"
  control: "12px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "16px"
  xl: "18px"
components:
  button-primary:
    backgroundColor: "{colors.terracotta-rose}"
    textColor: "{colors.pure-paper}"
    rounded: "{rounded.pill}"
    padding: "12px 18px"
    height: "46px"
  button-primary-active:
    backgroundColor: "{colors.terracotta-deep}"
  button-secondary:
    backgroundColor: "{colors.oat-surface}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.pill}"
    padding: "12px 18px"
    height: "46px"
  card-default:
    backgroundColor: "{colors.pure-paper}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.card}"
    padding: "18px 16px"
  input-field:
    backgroundColor: "{colors.pure-paper}"
    textColor: "{colors.espresso-ink}"
    rounded: "{rounded.control}"
    padding: "11px 14px"
    height: "46px"
  tabbar:
    backgroundColor: "rgba(255, 255, 255, 0.94)"
    textColor: "{colors.walnut-muted}"
    padding: "6px 6px 10px"
---

# Design System: Kristance

## Overview

**Creative North Star: "The Linen Scrapbook"**

Kristance feels like a private, hand-kept Polaroid scrapbook tucked beside the bed rather than a social feed or productivity tracker. Surfaces are warm cream and crisp paper framed by hairlines of sand; accents come from terracotta rose, soft sage, and honey amber. Nothing shouts, flashes red, or competes for attention.

The product is strictly an **Operate** surface built for iPhone (iOS 26+ standalone Home Screen PWA). Speed, thumb comfort, privacy clarity, and calm warmth outrank flashy visual tricks. Empty hours say *"busy or asleep"*, quiet pets take peaceful naps instead of getting sick, and notifications never leak message contents.

Confirmed visual rejections:
- No generic dark-neon or purple-gradient "AI app" palettes.
- No surveillance cues, guilt-tripping badges, unread dot spam, or red warning streaks.
- No webpage feel (rubber-band body bounce, selectable chrome text, or auto-zooming inputs).

**Key Characteristics:**
- Warm linen-and-paper palette grounded in espresso ink (`#2d2420`) rather than harsh pure black.
- Locked `100dvh` native iPhone shell: frosted top bar, inner-only scrolling, fixed 5-tab bottom bar.
- Soft pill controls and `18px` rounded cards paired with calm, low-opacity shadows.
- Two-column symmetry across **Today**, **OOTD**, and **Pets** daily tasks to mirror the couple itself.

## Colors

Warm daylight neutrals paired with muted botanical and clay accents. Every interactive color pairs with a soft tint surface for chips, tiles, and notices.

### Primary
- **Terracotta Rose** (`#d66e63`): Primary buttons, active tab icon/label, your clip play badge, today's calendar ring, and active plushie tile border.
- **Terracotta Deep** (`#be5b51`): Pressed state on primary buttons and high-contrast foreground text on blush surfaces (`#f7e3da`).
- **Blush Tint** (`#f7e3da`): Record CTAs, countdown boxes, active plushie tiles, and subtle warm banners.

### Secondary
- **Sage Leaf** (`#5f8d6e`): Partner's clip play badge, completed 5/5 streak tasks, checked visit items, E2EE Key ID pill, and success notices.
- **Sage Mist** (`#e6f0e9`): Partner tile tints, Play Day Vlog bar, completed task boxes, and confirmation notices.

### Tertiary
- **Honey Amber** (`#c98e32`): Favorited OOTD stars, streak milestone pills (`1d · 3d · 5d · 10d · 15d`), Snack Shop purchase buttons, pause/offline notices, and suitcase packing badge.
- **Honey Cream** (`#fbf1df`): Backgrounds for starred favorites, offline bar, pause banner, and snack-purchasable wardrobe items.

### Neutral
- **Linen Cream** (`#fdf8f3`): Global app canvas and frosted top bar base.
- **Pure Paper** (`#ffffff`): Elevated cards, inputs, modal surfaces, and frosted bottom tab bar base.
- **Oat Surface** (`#f8f0e8`): Secondary buttons, unselected segmented controls, subtle chips, and inactive tiles.
- **Sand Border** (`#ede3d9`): All `1px` hairlines dividing cards, chrome bars, and timeline pills.
- **Espresso Ink** (`#2d2420`): Primary text and headings (never `#000000`).
- **Walnut Muted** (`#756760`): Secondary captions, metadata, inactive tabs, and helper copy.
- **Cinema Charcoal** (`#171210`): Full-screen Daily Vlog Player stage background only.

### Semantic Error
- **Berry Danger** (`#b94a48`) on **Berry Mist** (`#f9e6e5`): Destructive confirmations (delete, unpair, delete account) and actionable error banners only.

### Named Rules
**The Two-Tone Couple Rule.** Whenever both partners appear side by side, your side gently leans warm (Terracotta/Blush) and your partner's side leans calm (Sage/Mist) — creating instant recognition without loud avatars or badges.

**The Calm Absence Rule.** Missing clips, paused prompts, offline states, and quiet pets use soft Oat, Slate, or Honey Cream — never Berry Danger red.

## Typography

**Display / Body / UI Font:** `-apple-system, BlinkMacSystemFont, "SF Pro Rounded", "SF Pro Text", system-ui, sans-serif` — leans directly on Apple's native rounded system typography so the PWA blends seamlessly with iOS 26. Monospace (`ui-monospace, SFMono-Regular, Menlo, monospace`) is reserved strictly for copyable recovery codes, key fingerprints, and pairing payloads.

### Hierarchy
- **Countdown Hero** (`800`, `30px`, `1.05` line-height, `-0.02em` tracking): Visit days/hours/minutes boxes only (target: add `font-variant-numeric: tabular-nums`).
- **Screen Title** (`700`, `20px`, `1.2` line-height, `-0.02em` tracking): Top navigation bar titles.
- **Card Title** (`700`, `18px`, `1.25` line-height, `-0.01em` tracking): Section headings inside cards.
- **Body & Buttons** (`400–600`, `15px`, `1.4` line-height): Captions, messages, checklists, primary buttons.
- **Input Floor** (`400`, `16px`, `1.4` line-height): Mandatory minimum on every `<input>`, `<textarea>`, and `<select>` so iOS Safari never auto-zooms on focus.
- **Meta & Helper** (`600`, `12.5px`, `1.3` line-height): Subtitles, timestamps, card descriptions, badges.
- **Tab Label** (`600–700`, `10.5px`, `0.01em` tracking): Bottom 5-tab bar labels only.

**The No-Zoom Input Rule.** Never lower `<input>`, `<textarea>`, or `<select>` font size below `16px` on mobile.

## Layout

- **Phone-first container:** Centered column up to `max-width: 480px`, `height: 100dvh` (`overflow: hidden`) inside `body { position: fixed; inset: 0; }`.
- **Safe-area chrome:** Frosted top bar pads `calc(env(safe-area-inset-top) + 10px)`; bottom tab bar pads `max(env(safe-area-inset-bottom), 10px)`.
- **Scroll ownership:** Only `.ios-content` scrolls vertically (`padding: 14px 16px 20px; gap: 14px`). Full-screen modals portal directly to `document.body` so they escape `.ios-content`'s iOS WebKit stacking context and size to `height: 100%; max-height: 100%`.
- **Symmetrical grids:** Side-by-side `repeat(2, minmax(0, 1fr))` with `10px` gap for Today, OOTD, Streak tasks, and Wardrobe; `repeat(5, minmax(0, 1fr))` for the 10-kid plushie grid and streak milestone strip; `repeat(7, minmax(0, 1fr))` for the OOTD calendar.

## Elevation & Depth

Kristance stays **flat-to-softly-lifted** — warm paper layers separated primarily by `1px solid #ede3d9` sand hairlines and gentle surface tint shifts, backed by barely-there warm shadows rather than heavy drop shadows.

### Shadow Vocabulary
- **Card Lift:** `0 2px 10px rgba(45, 36, 32, 0.04)` — subtle resting elevation on white `.card` containers and media tiles.
- **Segment Pill:** `0 1px 4px rgba(45, 36, 32, 0.08)` — active thumb inside segmented controls.
- **Floating Toast:** `0 8px 24px rgba(0, 0, 0, 0.22)` — temporary reward banners floating above the top bar.
- **Dialog Card:** `0 12px 32px rgba(0, 0, 0, 0.28)` — centered QR scanner modal only.
- **Chrome Frosted Glass:** `backdrop-filter: blur(14–16px)` on `.ios-topbar` (`var(--topbar-bg)`) and `.ios-tabbar` (`var(--tabbar-bg)`).

### Dark Mode (Cozy Espresso)
Implemented via `@media (prefers-color-scheme: dark)` in `src/styles/tokens.css` plus dual `<meta name="theme-color">` tags in `index.html`:
- Canvas `#181311` · Cards `#231c19` · Soft `#2e2521` · Borders `#3d312c`
- Text `#f7efe9` · Muted `#b5a69d`
- Accents warmed for dark contrast: Terracotta `#e68176` · Sage `#7ab58d` · Amber `#e3aa4b` · Danger `#e27d7a`
- Plushie Room switches cleanly to cozy dusk walls & floors.

## Shapes

- **Cards:** `18px` radius (`--radius-card`).
- **Media frames & clip tiles:** `14–16px` radius (`--radius-media`), `aspect-ratio: 3 / 4` for vertical phone video and OOTD portraits.
- **Inputs, selects, wardrobe chips, task rows:** `12px` radius.
- **Buttons, tab pills, badges, segmented controls, date nav:** Full pill (`999px`).

## Components

- **Buttons:** Pill-shaped, `min-height: 46px`, bold `15px` label, subtle `transform: scale(0.985)` tap feedback. Primary uses Terracotta Rose; Secondary uses Oat Surface with Sand border; Destructive uses Berry Danger.
- **Cards:** Pure Paper (`#ffffff`), `1px` Sand border, `18px` radius, `18px 16px` padding, `14px` internal vertical gap.
- **Bottom Tab Bar:** 5 equally spaced tabs (`Today · OOTD · Pets · Visit · You`) with `22×22` stroke icons (`1.9` stroke width) and `10.5px` labels, `min-height: 46px` per target. Active tab uses Terracotta Rose.
- **Segmented Controls:** Sleek native iOS translucent track (`--segment-track`, `12px` radius, `3px` inner padding, no outer border) with lifted `--surface-elevated` thumb (`9px` radius, `--shadow-seg`), used uniformly across 2-, 3-, and 4-tab switchers (`OOTD`, `Pets`, `Visit`, `Memory Map`, `Prompts`).
- **Full-Screen Modals / Sheets:** Portaled to `document.body` (`z-index: 200–220`), `height: 100%`, header with exit control, inner-scrolling body with safe-area bottom padding.
- **Plushie Room (Signature):** Layered warm gradient wall + floor stage (`184px` min height) switching to calm dusk slate when napping, gently bobbing spotlight plushie (`PlushieArt`), optional `SuitcaseArt` countdown prop, floating `z z` or `❤️` pop.
- **Floating Toast:** Deep sage (`#2f5740`) pill banner portaled above the top bar (`z-index: 250`) with dismiss button.

## Do's and Don'ts

### Do:
- **Do** portal every full-screen modal, sheet, and floating toast directly to `document.body` so iOS WebKit never traps them behind blurred navigation bars.
- **Do** maintain at least `44×44px` interactive hit areas on all iPhone controls (expand smaller visual icons with padding).
- **Do** use `font-size: 16px` minimum on every editable field and `tabular-nums` on timers/countdowns.
- **Do** keep global `-webkit-user-select: none` on UI chrome and tiles while keeping inputs and `.mono-box` copyable.
- **Do** express absence, pauses, and offline states warmly in Oat, Slate, or Honey Cream.

### Don't:
- **Don't** introduce raw developer jargon (`VITE_*`, `Step 0`, `Step 1 notes`, SQL filenames) in everyday user-facing screens.
- **Don't** scatter raw hard-coded hex colors inside `src/styles/app.css` or inline JSX styles when a `tokens.css` custom property fits.
- **Don't** mix raw emoji glyphs (`⏮`, `⏸`, `🔊`, `🍪`, `🔥`) in primary navigation or media controls when clean uniform icons belong.
- **Don't** add guilt-based streak punishment, unread red-dot urgency, or hidden destructive actions.
- **Don't** exceed the `480px` single-column shell or re-enable body bounce scrolling on iOS.

## Living Standards & Engineering Invariants (V2+)

Every new screen, modal, or interaction in Kristance MUST follow these invariants (learned directly from real-iPhone testing):

1. **4-Tab Ritual Shell + Top-Right Profile & Streak:**
   - Bottom dock holds 4 equal-width ritual tabs: **`Today`** (right now & daily rituals), **`Plushies`** (cozy room & care), **`Together`** (`Next Visit` & `Watch & Listen`), and **`Memories`** (`Map`, `Outfits`, `Doodles`, `Journal`).
   - Account/settings (`SettingsScreen`) lives behind the top-right **Profile Avatar**, and Couple Stats/Streak (`StatsSheetModal`) lives behind the quiet top-right icon pill. Keep `TodayScreen` mounted across tab switches so Realtime channels, decrypted blobs, and selected hour never reset.

2. **4-Theme WCAG AA Parity (Light + Dark = 8 Palettes):**
   - Preserve all 4 themes (`Midnight Navy` default, `Forest Pine`, `Linen & Rose`, `Blush & Velvet`) in both Light & Dark mode.
   - Always use semantic tokens: `--on-primary` on `--primary`, `--on-danger` on `--danger`, `--sage-text` on `--sage-soft`, `--empty-text` on `--empty-bg`, `--focus-ring` on focus outlines, `--story-glass` on media overlays, and per-theme `--shadow-card` / `--shadow-polaroid` / `--shadow-seg` + `--sky-*` gradients. Never hardcode Linen/rose hex values inside shared components.

3. **3-Voice Scrapbook Typography:**
   - **`Fraunces` (`--font-display`):** Editorial screen titles, date headers, Daily Question prompts, and Polaroid viewfinder/empty headings.
   - **`SF Pro Rounded` (`--font-sans` with `tabular-nums`):** Crisp UI controls, clocks, temperatures, counters, and `16px` minimum editable inputs.
   - **`Caveat` (`--font-hand`):** Handwritten scrapbook captions on Polaroid chins, partner cozy status whispers, `"busy or asleep"` cards, and sticky notes.

4. **Shared Date Bar + Swipe-Down Calendar Pattern:**
   - Any dated view (Today, Outfits) uses the compact inline `.moment-date-bar` with `‹` + clickable `Fraunces` `.date-label-btn` + `›`, opening the shared swipe-down `<DatePickerModal>` (supports optional `customActiveDays`, `favoriteDays` gold dots, and legend labels). Do **not** add a separate `Calendar` sub-tab.

5. **Clean Empty States & Zero Overlapping Chrome:**
   - Empty slots use soft tinted stationery cards (`--partner-bg` / `--mine-bg`, subtle hairline border — never dashed upload dropzones) with `"busy or asleep"` in `Caveat` and **no** helper-text noise like `"tap plushie"` underneath.
   - Never float persistent overlays/flyers over video panes or react buttons; surface the Daily Question as a single inline tactile wax-seal envelope card below the Polaroid spread.

6. **Framer Motion Centering Invariant (Critical):**
   - **Never** combine CSS `transform: translateX(-50%)` or `translateY(-50%)` with Framer Motion `x` / `y` / `scale` on the same element — Motion's inline transform overwrites CSS centering and shifts/drops the element on first press or animation.
   - Always place centered animated elements inside a **non-animated positioning wrapper** (`.floating-toast-wrap`, `.sheet-toast-wrap`, `.cameo-bubble-anchor`, `.room-need-anchor`, `.story-react-pop-anchor`) or position fixed-size controls with `calc(50% - halfSize)` instead of `translate`. Use `overflow-x: clip; overflow-y: visible;` on containers holding pop-above bubbles.
   - Anchor edge-placed `<PlushieCameo>` bubbles inward so they never clip off narrow iPhones: centered inside centered cards, left-anchored (`left: 0; transform: none;`) on left-edge strips (`ctx-ootd`), and right-anchored (`right: 0; transform: none;`) on right-edge headers (`is-compact` on Visit/Settings).

7. **iOS Sheet, Story Viewer & Ghost-Click Invariants:**
   - Wrap every portaled sheet/modal in `<AnimatePresence>` with matching `exit` animations, separate backdrop mount fade from 1:1 drag fade (`.sheet-backdrop-scrim`), add `Escape` key dismissal + focus restoration, and keep pull-down drag tracking responsive (`dragElastic: 0.92` + animated fly-out on dismiss).
   - Guard full-bleed buttons beneath modals and swipeable decks (e.g., `.moment-pane-open-btn`) with a short post-close / post-swipe click suppression window so iOS Safari's delayed synthetic `click` never re-opens content underneath.
   - Call `e.preventDefault()` when closing a story viewer via tap. In `ClipViewerModal`, tapping the last clip in a playlist **or** the sole clip in single-clip mode exits cleanly (while holding `>= 160ms` pauses).

8. **Canvas Thumbnails & Accessibility Floor:**
   - Always pass `className="doodle-canvas-el"` (`width: 100%; height: 100%; display: block;`) to `<DoodleCanvas>` inside sized square preview containers, and pass `initialDoodleId` so tapping any gallery thumbnail opens that exact sticky note.
   - Maintain `>= 44×44px` interactive hit targets (expanding visually small pills via `::after`), keep pinch-to-zoom enabled in `index.html`, enforce high-specificity `@media (prefers-reduced-motion: reduce)` selectors matching the exact animation specificity, avoid nested buttons inside `role="button"`, and keep copy warm, gender-neutral, and jargon-free.
