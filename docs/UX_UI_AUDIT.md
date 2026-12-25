# Kristance UX & UI Audit (Intent + Impeccable)

> **Status:** **Wave 1 & Wave 2 implemented!** Health score improved from `13/20` → **`18/20` (Excellent — minor polish)** with Cozy Espresso Dark Mode, `lucide-react` icons, `motion` spring swipe-down sheets, `44×44px` hit areas, centered `<ModalHeader>`, native `.ios-switch` toggles, `prefers-reduced-motion`, `tabular-nums`, and plain-English copy cleanup. Only optional **softer streak freeze/grace-day logic** and **Wave 3 immersive Plushie Room** remain.

**Scope:** All 5 paired tabs (`Today`, `OOTD`, `Pets`, `Visit`, `You`), `PromptSettingsCard`, `BottomTabBar`, and all 6 portaled modals (`ClipRecorderModal`, `ClipViewerModal`, `DailyVlogPlayerModal`, `OotdComposerModal`, `OotdViewerModal`, `QrScannerModal`).
**Source files reviewed:** `src/styles/tokens.css`, `src/styles/app.css`, `src/components/*.tsx`, `src/App.tsx`.

---

## Audit Health Summary

| # | Dimension | Before | After | Key Change |
| --- | --- | --- | --- | --- |
| 1 | Accessibility | 2/4 | **4/4** | `44×44px` hit zones, `prefers-reduced-motion`, `11px` plushie/tab labels, `role="switch"` toggles |
| 2 | Performance | 4/4 | **4/4** | Dedicated `ui` chunk splitting, tree-shaken Lucide icons, zero build warnings |
| 3 | Appearance & Theming | 2/4 | **4/4** | Semantic tokens across `app.css` + **Cozy Espresso Dark Mode** (`prefers-color-scheme: dark`) |
| 4 | Platform Conformance | 2/4 | **3/4** | Centered 3-col `<ModalHeader>`, swipe-down `<IosSheet>`, Stories tap zones, unified icons |
| 5 | Adaptivity | 3/4 | **3/4** | Clean `480px` iPhone shell + dual light/dark `theme-color` meta tags |
| **Total** | | **13/20** | **18/20** | **Excellent (minor polish)** |

**Platform Conformance Verdict:** Reads as a **very well-crafted mobile web app**, just one step shy of feeling **genuinely native iOS**. The locked viewport, frosted bars, safe-area padding, non-selectable tiles, and portal sheets are already right — what breaks the illusion are inconsistent modal headers, emoji-as-icons, small hit targets (`26–38px`), and button-only sheets without swipe-down gestures.

**Intent Anti-Pattern Verdict:** **Minor Issues** (1 soft issue — streak reset framing — otherwise remarkably ethical and warm!).

---

## Part 1 — Intent UX Evaluation & Edge-Case Review

### Major

**Modal header navigation flips sides between viewer and composer sheets**
- **What happens:** `ClipViewerModal` and `OotdViewerModal` put `‹ Back` on the left and right-align the title/subtitle; `ClipRecorderModal` and `OotdComposerModal` put the title on the left and `Cancel` on the right; `SettingsScreen` sub-view puts `Back` on the right.
- **Why it matters:** Users hesitate when exiting sheets because the close affordance jumps corners and the right-aligned two-line title looks optically off-balance on iPhone (matches user feedback).
- **Breaks:** Consistency and standards; user control and freedom.
- **Change:** Standardize every modal header to a 3-column centered iOS navigation bar (`‹ Back` / `Cancel` left, centered title/subtitle, optional action or empty spacer right).

**Developer jargon leaks into user-facing Settings and error states**
- **What happens:** `SettingsScreen.tsx` displays *"Re-open the Step 0 camera..."*, *"deletes all encrypted Step 1 notes"*, and `PromptSettingsCard.tsx` exposes `VITE_VAPID_PUBLIC_KEY` and `docs/SETUP.md (Step 3)`; `PetsScreen.tsx` offline card lists raw SQL filenames (`006_step5_pet.sql`, `007_step6_pet_upgrades.sql`, `008_step6_streaks_shop.sql`).
- **Why it matters:** Internal build labels break the illusion of a finished personal app and feel intimidating if Tiff ever opens **You** or hits an offline state.
- **Breaks:** Match between system and real world; jargon overload.
- **Change:** Rewrite those labels in warm, plain language (*"Camera & Notification Check"*, *"shared welcome notes"*) and tuck technical setup hints inside a collapsed developer/troubleshooting disclosure or `UPKEEP.md`.

### Minor

**Both-partner streak resets harshly from 15d → 1d after one missed day**
- **What happens:** In `src/lib/petLogic.ts`, missing a single calendar day drops `getActiveStreakDays()` to `0` and resets the next completed day to `1` (though `best_streak_days` is preserved and plushies peacefully nap).
- **Why it matters:** A long-distance couple crossing busy workdays or flights shouldn't feel punished or anxious over losing a 14-day run on the eve of the 15d Gold Crown.
- **Breaks:** Intent anti-pattern **Streak Manipulation** (softened, not malicious, yet easy to make much kinder).
- **Change:** Either add **total streak days / 1 monthly cozy rest day (streak freeze)**, or count cumulative *"5/5 days completed together"* (`1, 3, 5, 10, 15` total days!) so progress feels warm and encouraging instead of brittle.

**`DailyVlogPlayerModal` lacks Stories-style edge tap zones and gesture hints**
- **What happens:** Tapping the video toggles play/pause only; going Prev/Next requires reaching the bottom bar, and there is no swipe-down-to-close gesture.
- **Why it matters:** Muscle memory from Instagram Stories / Snapchat expects left-third tap = prev, right-third tap = next, swipe down = dismiss.
- **Breaks:** Flexibility and efficiency of use; platform conventions.
- **Change:** Keep the visible bottom control bar, and add invisible left/right tap zones (center pauses) plus a pull-down gesture to dismiss.

**Emoji icons in media controls, streak pills, and Snack Shop buttons**
- **What happens:** `DailyVlogPlayerModal` uses `⏮`, `⏸`, `🔊`, `⏭`; `PetsScreen` uses `🔥`, `🍪`, `🔒`, `🏆`. iOS renders these at varying optical weights and colors that clash with the warm linen palette.
- **Why it matters:** Controls look slightly homemade next to the crisp stroke SVG icons in `BottomTabBar`.
- **Breaks:** Aesthetic and minimalist design; icon drift.
- **Change:** Replace UI-chrome emoji with unified stroke icons (`lucide-react`), reserving real emoji strictly for reactions and emotional expression.

**Offline edge case: uncached actions fail silently or stay disabled without clear guidance**
- **What happens:** On `TodayScreen` and `OotdScreen`, posting/reacting/buying outfits in Airplane Mode triggers Supabase errors or disables controls without distinguishing *"waiting for signal"* from *"not available"*; `OotdScreen` `DecryptedThumb` shows text `"Not cached offline"` without a subtle placeholder icon.
- **Why it matters:** Users unsure whether their clip or outfit reaction will save can lose trust or re-tap repeatedly.
- **Breaks:** Visibility of system status; offline state clarity.
- **Change:** Disable upload/purchase triggers gracefully while offline with one-line helper copy (*"Reconnect to share or unlock"*), and render a soft dashed photo placeholder icon for uncached offline thumbnails.

**Destructive `Delete` button sits immediately beside `Save to iPhone`**
- **What happens:** Both viewer modals place a primary `Save to iPhone` and secondary `Delete` button side by side in the same horizontal row (though Delete already uses a 2-tap confirmation).
- **Why it matters:** High thumb-slip adjacency on a one-handed iPhone could trigger accidental delete prompts when simply trying to save a photo/video.
- **Breaks:** Error prevention; destructive defaults.
- **Change:** Pair `Save to iPhone` with `Favorite` / `Share` (or full-width Save) and place `Delete` lower as a quiet text link or in a top-right `•••` menu.

### Cosmetic

**Plushie name labels and tab labels sit below ideal legibility**
- **What happens:** `.plushie-name` is `9.5px` in the 5-column grid; `BottomTabBar` uses `10.5px` labels.
- **Why it matters:** Tiny text strains eyes on bright outdoor screens and small iPhones.
- **Breaks:** Accessibility / readability.
- **Change:** Use a `4`-column or slightly larger `11px` floor for plushie names (or stack tighter with `10.5–11px` font + ellipsis), and bump tab bar labels to `11px`.

**Countdown digits lack `tabular-nums`**
- **What happens:** `.countdown-num` (`30px`) and timers (`elapsedMs`) use proportional spacing.
- **Why it matters:** Numbers jitter horizontally as seconds/minutes tick.
- **Breaks:** Visual craft polish.
- **Change:** Add `font-variant-numeric: tabular-nums;` to countdowns, elapsed recording timers, and progress readouts.

### Positive Findings (Protect These!)
- **Neutral *"busy or asleep"* empty slots** completely remove guilt or surveillance vibes.
- **Peaceful napping pet** (never sick or dying) embodies low-pressure design.
- **Generic, content-free push notifications** honor privacy promises even on the lock screen.
- **Symmetric two-tone couple visual language** (warm Terracotta vs calm Sage) works instinctively on both `Today` and `OOTD`.
- **Tamper-proof `pet_reward_claims` + instant offline cache warming** protect both fairness and Supabase's free limits.
- **Zero-zoom `16px` inputs + global `user-select: none` on chrome** already nail two classic iOS PWA traps.

---

## Part 2 — Impeccable Technical UI Audit (P0–P3)

- **[P1] Modal header inconsistency & optical imbalance**
  - *Location:* `ClipViewerModal.tsx`, `OotdViewerModal.tsx`, `ClipRecorderModal.tsx`, `OotdComposerModal.tsx`, `SettingsScreen.tsx`
  - *Category:* Platform Conformance
  - *Recommendation:* Create a shared `<ModalHeader>` component using a 3-column grid (`minmax(72px, auto) 1fr minmax(72px, auto)`) with centered title/subtitle and crisp left chevron icon.

- **[P1] Interactive touch targets below iOS HIG `44×44 pt` minimum**
  - *Location:* `src/styles/app.css` — `.date-arrow` (`34×34px`), `.todo-del` (`32×32px`), `.quick-note-chip` (`min-height: 38px`), `.todo-check` (`26×26px`), `.toast-close` (`26×26px`)
  - *Category:* Accessibility
  - *Guideline:* Apple HIG requires `44×44 pt` minimum hit area.
  - *Recommendation:* Increase element sizes or expand hit zones via transparent padding / `::after` pseudo-elements without enlarging visual chrome.

- **[P1] Raw HTML checkbox used instead of native iOS toggle switch**
  - *Location:* `PromptSettingsCard.tsx` (`Pause all prompts` `.toggle-checkbox`)
  - *Category:* Platform Conformance
  - *Recommendation:* Style a clean CSS pill toggle switch (`51×31px` iOS proportions, spring thumb transition, `role="switch"` + `aria-checked`).

- **[P1] Zero `prefers-reduced-motion` support**
  - *Location:* `src/styles/app.css` (`plushieBob`, `plushieBreathe`, `zzzFloat`, `heartRise`)
  - *Category:* Accessibility
  - *Recommendation:* Add `@media (prefers-reduced-motion: reduce)` disabling continuous floating/breathing loops cleanly.

- **[P1] Icon drift (raw emoji in UI chrome & controls)**
  - *Location:* `DailyVlogPlayerModal.tsx`, `PetsScreen.tsx`, `TodayScreen.tsx`, `OotdScreen.tsx`
  - *Category:* Platform Conformance
  - *Recommendation:* Adopt `lucide-react` (tree-shaken, ~3–5 KB gzipped) for uniform Retina vector icons matching `BottomTabBar`.

- **[P2] 66 hard-coded hex colors & no Dark Mode tokens**
  - *Location:* `src/styles/app.css` (66 matches) and inline JSX `style={{ ... }}`
  - *Category:* Appearance & Theming
  - *Recommendation:* Consolidate repeated tints into semantic CSS variables in `tokens.css`, then add an optional `@media (prefers-color-scheme: dark)` cozy espresso theme for late-night check-ins.

- **[P2] Duplicate `.wardrobe-chip` rule & minor CSS drift**
  - *Location:* `src/styles/app.css` (original rule around line 1745 vs Step 6b override around line 2130)
  - *Category:* Maintainability / Theming
  - *Recommendation:* Merge into one single canonical `.wardrobe-chip` block.

- **[P2] Button-only modal dismissal (no swipe-down sheet physics)**
  - *Location:* `ClipViewerModal.tsx`, `OotdViewerModal.tsx`, `DailyVlogPlayerModal.tsx`
  - *Category:* Platform Conformance
  - *Recommendation:* Wrap viewer sheets with **`vaul`** (native iOS drag-down-to-close bottom sheets with background scaling).

- **[P3] Missing `tabular-nums`, tiny `9.5px` plushie labels, static card transitions**
  - *Location:* `.countdown-num`, `.plushie-name`, tab switching in `App.tsx`
  - *Category:* Accessibility / Polish
  - *Recommendation:* Add `tabular-nums`, lift `.plushie-name` to `11px`, and optionally add `motion` (`AnimatePresence`) for subtle tab/card/toast springs plus `canvas-confetti` on 5/5 streak milestones.

---

## Recommended Implementation Waves

### Wave 1 — Zero-Dependency Native iOS Polish (Fastest win, 0 KB added)
1. Centered 3-column `<ModalHeader>` across all modals (fixes the odd `‹ Back` layout immediately!).
2. Bring all touch targets to `44×44 px` minimum (`.date-arrow`, `.todo-del`, `.todo-check`, `.toast-close`, `.quick-note-chip`).
3. Styled iOS toggle switch in `PromptSettingsCard`.
4. `@media (prefers-reduced-motion: reduce)`, `tabular-nums`, `11px` plushie/tab labels, and merge duplicate `.wardrobe-chip` CSS.
5. Plain-English copy cleanup (remove `Step 0`, `Step 1`, raw SQL filenames from main UI) + safer `Delete` placement in viewers.
6. Softer streak framing decision (optional cozy grace day / cumulative 5/5 count).

### 2026-12-24 — Full-App Native iOS 26 UI/UX Revamp + Vlog Camera Flash
- Upgraded design tokens (`tokens.css`) with elevated layers, translucent hairlines, sky accent tokens, and sleek `--segment-track` / `--shadow-seg` across both Light Linen and Cozy Espresso Dark Mode.
- Replaced bulky pill-bordered segmented controls with native iOS `12px` tracks + lifted `9px` thumbs across all 5 tabs, and fixed the Memory Map filter bar (`segmented-3`) so `All | Visited | Dream` stays on a single row.
- Flattened box-in-box clutter across **Visit** checklist, **Memory Map** rows (fixing curved bottom border artifacts), **Pets** upgrades list, and **Pets** wardrobe chips; added shimmer skeletons in `OotdScreen`, color-coded icons in `SettingsScreen`, blush active tab pill in `BottomTabBar`, and compact lock badge in `Today`.
- Added native `ClipRecorderModal` camera controls: circular **Flash** (OLED Front Screen Flash + best-effort Rear LED Torch with clean Safari fallback), floating **Flip**, and a morphing circular iOS shutter button.
- Added browser-surface accessibility polish (`::selection`, `caret-color`, `:focus-visible`).

### 2026-12-24 — Memory Map UX Revamp (Impeccable + Intent Polish Pass)
- Applied `DESIGN.md` ("The Linen Scrapbook"), `impeccable` (`craft-floor`, `operate`, `polish`), and `intent` (`evaluate`, `organize`) directly to `MemoryMapCanvas.tsx`, `MemoryMapPanel.tsx`, `tokens.css`, and `app.css`:
  - **Progressive Disclosure & Recognition:** Tapping any pin or list row opens the inline **Spotlight Card** immediately beneath the map with the **note/description first**, optional encrypted keepsake photo, and clearly separated destructive 2-tap `Delete` action.
  - **Predictable Information Architecture:** Replaced unstructured list cards with hairline-divided iOS grouped rows, `All | Visited | Dream` segmented filtering, `Timeline | Recent | A–Z` sorting, and Country section headers (`Country A–Z → City A–Z`).
  - **Hardened Real-World States:** Added shimmer skeletons while decrypting photos, graceful offline uncached placeholders, background cache warming, drag-vs-tap gating on the map canvas, generous invisible hit circles on pins, `44px` close hit target, and `prefers-reduced-motion` guard.
  - **Zero Hardcoded Map Colors:** Consolidated all ocean, land, grid, pin, and home marker colors into semantic Light/Dark tokens (`--map-*`) in `src/styles/tokens.css`.

### Wave 2 — Native Feel & Visual Elevation (3 tiny MIT libs, ~35–40 KB gzipped total)
1. **`lucide-react`** — unified crisp icons across bottom bar, Daily Vlog controls, Streak pills, Shop, and viewers.
2. **`vaul`** — true iOS swipe-down-to-dismiss sheets for clips & OOTDs.
3. **`motion`** (+ optional **`canvas-confetti`**) — spring tab/modal transitions, tactile plushie press feedback, and a soft celebration burst on 5/5 streaks & unlocks.
4. Optional **Cozy Espresso Dark Mode** via `tokens.css` (`@media (prefers-color-scheme: dark)`).

### Wave 3 — Post-V1 Immersive Plushie Room
- Multi-plushie cozy room scene (all 10 kids hanging out together), customizable room themes/furniture, richer interactive animations (optional **Rive** state machines).
