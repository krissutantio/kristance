---
name: Kristance
description: A warm, private, luminous iPhone Home Screen app for two people in a long-distance relationship.
version: "3.0"
themes:
  default: navy
  available: [navy, forest, linen, blush]
  modes: [light, dark]
colors:
  navy-light:
    bg: "#f6f8fc"
    surface: "#ffffff"
    surface-soft: "#ecf1f8"
    primary: "#2563eb"
    primary-deep: "#1d4ed8"
    sage: "#0f766e"
    amber: "#d97706"
    danger: "#c81e1e"
    text: "#0f172a"
    text-muted: "#475569"
  navy-dark:
    bg: "#0a0f1c"
    surface: "#121a2e"
    surface-soft: "#1b2640"
    primary: "#60a5fa"
    primary-deep: "#3b82f6"
    sage: "#34d399"
    amber: "#fbbf24"
    danger: "#f87171"
    text: "#f1f5f9"
    text-muted: "#94a3b8"
typography:
  display: "\"Fraunces\", Georgia, \"Times New Roman\", serif"
  sans: "-apple-system, BlinkMacSystemFont, \"SF Pro Rounded\", \"SF Pro Text\", system-ui, sans-serif"
  hand: "\"Caveat\", \"Snell Roundhand\", \"Bradley Hand\", cursive"
  mono: "ui-monospace, SFMono-Regular, Menlo, Monaco, monospace"
  countdown-hero:
    fontFamily: "{typography.display}"
    fontSize: "48px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.03em"
  eyebrow-meta:
    fontFamily: "{typography.sans}"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.08em"
    textTransform: "uppercase"
  title-screen:
    fontFamily: "{typography.display}"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.025em"
  title-card:
    fontFamily: "{typography.display}"
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.018em"
  body:
    fontFamily: "{typography.sans}"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.4
  input:
    fontFamily: "{typography.sans}"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  card: "20px"
  media: "14px"
  control: "12px"
  pill: "999px"
depth:
  glass-blur: "blur(20px) saturate(180%)"
  specular-top: "inset 0 1px 0 rgba(255, 255, 255, 0.72)"
  shadow-cta: "0 8px 20px -6px color-mix(in srgb, var(--primary) 45%, transparent), var(--specular-top)"
motion:
  tactile: "stiffness: 520, damping: 30 (press scale(0.96))"
  paper: "stiffness: 260, damping: 24"
  ambient: "6–12s drift"
shell:
  tabs: [Today, Plushies, Together, Memories]
---

# Design System: Kristance

## Creative North Star (V3): "Luminous Scrapbook & Living Terrarium"

Kristance blends the warm editorial restraint of *Literal* and *Amie* with the atmospheric, living feel of *Endel* and *Gentler Streak*.

- **Split Energy:** Scrapbook views (`Today`, `Together`, `Memories`) stay crisp, airy, and typography-led so photos, sky washes, and doodles carry the color. Playful vibrancy and motion concentrate inside the full-bleed `Plushies` terrarium.
- **60-30-10 Vibrancy:** 60% clean high-contrast canvas, 30% quiet structural typography/hairlines, 10% high-chroma semantic accents. Never stack dusty mid-tone tints on top of each other.
- **One Hero Per Screen:** Every tab features exactly one dynamic focal element (Live Sky Pulse + Polaroid Spread on `Today`; Full-Bleed Room on `Plushies`; Oversized Editorial Countdown on `Together`; Edge-to-Edge Map/Gallery on `Memories`). Secondary lists use borderless hairline-grouped iOS rows, not stacked cards.
- **Optical Light Over Heavy Shadows:** Create depth via `backdrop-filter: blur(20px) saturate(180%)` glass chrome, `1px` inner top specular highlights (`inset 0 1px 0`), and soft color-matched shadows strictly on primary CTAs.
- **3-Spring Motion Grammar:** Use `tactile` (`stiffness: 520, damping: 30`, press `scale(0.96)`) for buttons/check-ins, `paper` (`stiffness: 260, damping: 24`) for sheets/wax-seal reveals, and `ambient` (slow `6–12s` drift) strictly for live sky washes and roaming plushies.
- **Purged V1 Rules:** Ignore all legacy 5-tab, SF-only, or Linen-only rules; strictly follow the 4-tab shell (`Today · Plushies · Together · Memories`), 3-voice typography (`Fraunces` + `SF Pro Rounded` + `Caveat`), and 4-theme Light/Dark semantic token architecture.

## Colors

Kristance ships **4 curated themes × Light/Dark (8 WCAG AA palettes)** defined in `src/styles/tokens.css`, selected via `<html data-theme="navy|forest|linen|blush">` (default `navy`, with `midnight` aliased for compatibility) and automatic `@media (prefers-color-scheme: dark)` adaptation.

| Theme | Selector | Light Primary | Dark Primary | Character |
| --- | --- | --- | --- | --- |
| **Midnight Navy** (default) | `data-theme="navy"` | `#2563eb` | `#60a5fa` | Luminous cobalt, deep teal & crisp slate |
| **Forest Pine** | `data-theme="forest"` | `#1b7a4e` | `#4ade80` | Botanical emerald, lake teal & soft pine |
| **Linen & Rose** | `data-theme="linen"` | `#c93e32` | `#ff7a6b` | Upgraded coral-terracotta & warm paper |
| **Blush & Velvet** | `data-theme="blush"` | `#c8286b` | `#fb6f92` | Vivid raspberry-rose & velvet plum |

### Semantic Token Roles
- **Canvas & Surfaces:** `--bg` (60% airy canvas), `--surface` / `--surface-elevated` (crisp cards & thumbs), `--surface-soft` (subtle quiet wells), `--border` / `--hairline` (structural hairlines).
- **Typography:** `--text` (high-contrast primary ink), `--text-muted` (secondary metadata & labels).
- **Primary Accent (10%):** `--primary` with `--on-primary` text, `--primary-deep` for pressed CTA states, `--primary-pressed` for WCAG-safe tinted text, `--primary-soft` / `--primary-border` for gentle active chips, and `--mine-bg`.
- **Partner / Botanical Secondary:** `--sage` with `--sage-soft`, `--sage-text`, `--sage-border`, and `--partner-bg`.
- **Rewards & Milestones:** `--amber` with `--amber-soft`, `--amber-text`, `--amber-border`.
- **Calm Empty & Media:** `--empty-bg` / `--empty-text` and `--cinema-bg` / `--media-bg` / `--story-glass`.
- **Destructive & Error Only:** `--danger` with `--on-danger`, `--danger-soft`, `--danger-border`.
- **Live Sky Washes:** `--sky-morning`, `--sky-day`, `--sky-dusk`, `--sky-night` (mapped to `--sky-sunrise` and `--sky-golden` plus `--sky-rain` and `--sky-snow` for weather FX).
- **Glass Chrome & Focus:** `--topbar-bg`, `--tabbar-bg`, `--segment-track`, `--focus-ring`, `--specular-top`.

### Named Rules
**The Two-Tone Couple Rule.** Whenever both partners appear side by side, your side gently leans primary (`--mine-bg` / `--primary`) and your partner's side leans secondary (`--partner-bg` / `--sage`) — instant recognition without loud avatars or badges.

**The Calm Absence Rule.** Missing clips, paused prompts, offline states, and quiet pets use soft `--empty-bg`, `--surface-soft`, or `--amber-soft` — never `--danger` red.

## Typography

Kristance speaks in **3 distinct typographic voices**, with monospace reserved strictly for copyable recovery codes, key fingerprints, and pairing payloads:

- **`Fraunces` (`--font-display`):** Editorial screen titles, card headings, date headers, Daily Question prompts, Polaroid empty headings, and the oversized hero countdown.
- **`SF Pro Rounded` (`--font-sans`):** Crisp UI controls, labels, eyebrow metadata, clocks, counters (`tabular-nums`), and `16px`-minimum editable inputs.
- **`Caveat` (`--font-hand`):** Handwritten scrapbook captions on Polaroid chins, partner status whispers, `"busy or asleep"` stationery cards, and sticky notes.

### Hierarchy
- **Countdown Hero (`.countdown-hero-num` / `.countdown-num`):** `700`, `48px` `Fraunces`, `line-height: 1`, `-0.03em` tracking, `tabular-nums`.
- **Screen Title (`.ios-topbar-title`):** `600`, `22px` `Fraunces`, `1.18` line-height, `-0.025em` tracking.
- **Card Title (`.card-title`):** `600`, `19px` `Fraunces`, `-0.018em` tracking.
- **Body & Buttons:** `400–600`, `15px` `SF Pro Rounded`, `1.4` line-height.
- **Input Floor:** `400`, `16px` minimum on every `<input>`, `<textarea>`, and `<select>` so iOS Safari never auto-zooms on focus.
- **Editorial Eyebrow (`.eyebrow-meta`):** `700`, `11px` `SF Pro Rounded`, uppercase, `0.08em` tracking, `--text-muted`.
- **Tab Label:** `600–700`, `11px` `SF Pro Rounded`, `0.01em` tracking.

**The No-Zoom Input Rule.** Never lower `<input>`, `<textarea>`, or `<select>` font size below `16px` on mobile.

## Layout

- **Phone-first container:** Centered column up to `max-width: 480px`, `height: 100dvh` (`overflow: hidden`) inside `body { position: fixed; inset: 0; }`.
- **4-Tab Ritual Shell:** Bottom frosted dock holds 4 equal-width tabs (`Today · Plushies · Together · Memories`). Account/settings live behind the top-right **Profile Avatar**; Couple Stats/Streak live behind the quiet top-right icon pill.
- **Safe-area chrome:** Frosted `.ios-topbar` pads `calc(env(safe-area-inset-top) + 8px)` (`.slim` pads `+ 6px`) beneath `#ios-statusbar-probe`; bottom `.ios-tabbar` pads `max(env(safe-area-inset-bottom), 10px)`.
- **Scroll ownership:** Only `.ios-content` scrolls vertically (`padding: 12px 16px 24px; gap: 14px`). Full-screen modals portal directly to `document.body`.
- **One Hero Per Screen:** Pair a single dynamic hero focal element per tab with borderless hairline-grouped iOS rows for secondary content instead of nested card stacks.

## Elevation & Depth

Depth comes from **optical light**, not heavy grey drop shadows:
- **Glass Chrome (`--glass-blur`):** `blur(20px) saturate(180%)` on `.ios-topbar`, `.ios-tabbar`, and `.hud-glass-pill`, allowing vibrant photography and sky washes to bleed through softly.
- **Inner Specular Highlight (`--specular-top`):** `inset 0 1px 0 rgba(255, 255, 255, 0.72)` (light) / `rgba(255, 255, 255, 0.11)` (dark) along the top edge of glass chrome and dark-mode cards.
- **Resting Surfaces:** `--shadow-card` (whisper-soft ambient lift), `--shadow-polaroid` (tactile photo print lift), and `--shadow-seg` (inset-lit active segmented thumb).
- **Luminous Primary CTA (`--shadow-cta`):** Color-matched `color-mix(in srgb, var(--primary) 45%, transparent)` glow reserved strictly for `.btn-primary`.

### 3-Spring Motion Grammar
- **`tactile`:** `stiffness: 520, damping: 30` (CSS fallback `--spring-tactile`), press `scale(0.96)` for buttons, check-ins, and quick reactions.
- **`paper`:** `stiffness: 260, damping: 24` (CSS fallback `--spring-paper`) for bottom sheets, modals, and wax-seal envelope reveals.
- **`ambient`:** Slow `6–12s` drift reserved strictly for live sky washes and roaming plushies. Respect `prefers-reduced-motion: reduce`.

## Shapes

- **Cards:** `20px` radius (`--radius-card`).
- **Media frames & clip tiles:** `14px` radius (`--radius-media`).
- **Inputs, selects, segmented tracks, task rows:** `12px` radius (`--radius-control`).
- **Buttons, tab pills, badges, date nav:** Full pill (`999px`, `--radius-pill`).

## Components

- **Primary Buttons (`.btn-primary`):** Pill-shaped, `min-height: 46px`, `--primary` fill, `--on-primary` label, `--shadow-cta` glow, pressing to `--primary-deep` with `scale(0.96)` via `--spring-tactile`.
- **Secondary & Destructive Buttons:** Secondary uses `--surface-soft` + `--border`; destructive uses `--danger` + `--on-danger`.
- **Glass Chrome Bars:** `.ios-topbar` (`--topbar-bg`) and `.ios-tabbar` (`--tabbar-bg`) both use `--glass-blur` and `--specular-top`.
- **Live Sky Partner Pulse (`.pulse-strip.postcard` / `.partner-pulse-hero`):** Full-width atmospheric hero card driven by `data-sky="morning|day|dusk|night"` (and weather `.sky-*` classes) with `Fraunces` name, `tabular-nums` clock, and `Caveat` status whisper.
- **Hero Countdown (`.countdown-hero-num` / `.countdown-num`):** Oversized `48px` `Fraunces` figures paired with `11px` `.eyebrow-meta` / `.countdown-unit` labels inside the boarding-pass ticket card.
- **Segmented Controls:** Translucent `--segment-track` (`12px` radius, `3px` inner padding) with lifted `--surface-elevated` thumb (`--shadow-seg`).
- **Full-Screen Modals / Sheets:** Portaled to `document.body` (`z-index: 200–220`), animated via `<AnimatePresence>` with separated backdrop scrim fade.
- **Plushie Room (Full-Bleed Terrarium):** Concentrates playful vibrancy, roaming plushies, wardrobe, and ambient drift using dedicated `--room-*` and `--shop-*` tokens.
- **Floating Toast:** Semantic `--toast-bg` / `--toast-text` pill portaled above the top bar (`z-index: 250`).

## Do's and Don'ts

### Do:
- **Do** use semantic custom properties from `src/styles/tokens.css` across all 4 themes × Light/Dark (8 palettes).
- **Do** follow the 3-voice typography system (`Fraunces` + `SF Pro Rounded` + `Caveat`) and keep inputs at `>= 16px`.
- **Do** create depth with `--glass-blur`, `--specular-top`, and `--shadow-cta` strictly on primary CTAs.
- **Do** keep one focal hero per tab and use borderless hairline-grouped iOS rows for secondary lists.
- **Do** portal every full-screen modal, sheet, and toast directly to `document.body` and keep `>= 44×44px` hit areas.

### Don't:
- **Don't** follow purged V1 rules (5-tab bar, SF-only typography, or Linen-only hex colors).
- **Don't** stack dusty mid-tone tints on top of each other or scatter raw hex colors in shared components.
- **Don't** introduce raw developer jargon (`VITE_*`, `Step 0`, SQL filenames) in everyday user-facing screens.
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
