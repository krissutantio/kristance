# Setup Guide

This guide covers putting **Kristance** online for free using **Cloudflare Pages** and **Supabase**, with no credit card required.

---

## Optional: Boarding Pass Flight Auto-Pull (Free, Private, Zero SQL)

No SQL migration is needed — flight details are encrypted end-to-end inside `couples.visit_title_ciphertext`!

### 1. Push & redeploy the Edge Function
```bash
git push
```
1. Open **Supabase** → **Edge Functions** → **`kristance-scheduler`** → **Code**.
2. Paste the updated [supabase/functions/kristance-scheduler/index.ts](../supabase/functions/kristance-scheduler/index.ts) and click **Deploy**.

### 2. Add ONE free flight lookup secret
Open **Supabase** → **Edge Functions** → **Secrets** and add **one** of these keys:

- **Chosen setup (RapidAPI Basic $0/mo, Hard Limit 400 units/mo, ±365-day flight range):** `AERODATABOX_RAPIDAPI_KEY` — paste your `X-RapidAPI-Key` from RapidAPI's **Endpoints** tab. *(RapidAPI shows a card on file requirement, but Basic uses Hard Limit so requests stop at the cap with $0 overage.)*
- **No-card alternative (permanently free, 100 req/mo, near-term flights):** `AVIATIONSTACK_API_KEY` — free key via [Aviationstack](https://aviationstack.com/).
- **Also supported (7-day trial only):** `AERODATABOX_APIMARKET_KEY` via [API.Market](https://api.market/).

> **Privacy & safety:** The API key stays strictly inside Supabase Edge Functions (never shipped in client code). The `flight_lookup` action requires your signed-in JWT, sends **only** the public flight number and travel date (zero names/emails/IDs), and encrypts the returned route, times, terminal, and gate with your couple's `AES-GCM-256` key before saving. Even without a key, manual entry + the **Live** status link work out of the box!

---

## V2 Step 7: Weekly Cozy Cup (Per-Partner Competition) Setup (1 minute)

No Edge Function redeploy needed!

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Weekly Competition database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/017_v2_weekly_competition.sql](../supabase/migrations/017_v2_weekly_competition.sql) and click **Run**.
   *(Creates `public.partner_weekly_stats` and atomic `increment_weekly_stat()` RPC with explicit `authenticated` + `service_role` grants, self-write RLS, and Realtime sync.)*

---

## V2 Step 6 (Idea #3): Shared Watch / Listen Queue Setup (1 minute)

No Edge Function redeploy needed (the `'watch_queue'` alert was already added in Step 4)!

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Watch / Listen Queue database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/016_v2_watch_queue.sql](../supabase/migrations/016_v2_watch_queue.sql) and click **Run**.
   *(Creates `public.watch_queue_items` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.)*

---

## V2 Step 5 (Idea #4): Private Encrypted Memory Map Setup (1 minute)

No Edge Function redeploy needed (the `'memory_map'` alert was already added in Step 4)!

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Memory Map database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/015_v2_memory_map.sql](../supabase/migrations/015_v2_memory_map.sql) and click **Run**.
   *(Creates `public.memory_pins` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.)*

---

## V2 Step 4 (Idea #2): Encrypted Doodle Board Setup (1 minute)

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Doodle Board database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/014_v2_doodles.sql](../supabase/migrations/014_v2_doodles.sql) and click **Run**.
   *(Creates `public.doodles` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.)*

### 3. Redeploy `kristance-scheduler` Edge Function (one-time for Ideas #2–#4!)
1. Open **Supabase → Edge Functions → `kristance-scheduler` → Code**.
2. Paste the updated [supabase/functions/kristance-scheduler/index.ts](../supabase/functions/kristance-scheduler/index.ts) and click **Deploy**.
   *(Adds generic push alerts for `doodle`, `watch_queue`, and `memory_map`, plus 30-day cleanup for non-favorite doodles.)*

---

## V2 Phase B2: Per-Kid Fullness & Daily Treat Basket Setup (1 minute)

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Phase B2 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/013_v2_kid_fullness.sql](../supabase/migrations/013_v2_kid_fullness.sql) and click **Run**.
   *(Adds `kid_fed_at` and `last_treat_basket_date` on `pet_state`, with explicit `authenticated` + `service_role` grants.)*

---

## V2 Phase B: Interactive Cozy Care Plushie Room Setup (1 minute)

No new environment variables or Edge Function redeploys needed!

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Phase B database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/012_v2_cozy_care_upgrades.sql](../supabase/migrations/012_v2_cozy_care_upgrades.sql) and click **Run**.
   *(Adds `hearts_count`, `total_hearts_earned`, `care_upgrades`, and `last_hearts_collected_at` on `pet_state`, with explicit `authenticated` + `service_role` grants.)*

### 3. Test Phase B on both iPhones
1. Open the **Pets** tab — watch all 10 kids **roam around the couch and rug** with gentle waddle animations and floating **`❤️` (cuddle)** & **`🍪` (snack)** request bubbles.
2. Tap a kid with a **`❤️`** bubble to collect bonus Hearts, tap a kid with a **`🍪`** bubble to feed the crew for big Hearts, and cuddle anyone else to earn tap Hearts.
3. Open **Upgrades** to level up *Fluffier Hugs*, *Heart Magnet*, *Happy Tummies*, *Music Box* (passive Hearts while away, up to 12h), and *Snuggle Pile* (+25% multiplier) — confirm Hearts and levels sync live on both phones!

---

## V2 Step 3: Immersive Plushie Room Setup (1 minute)

No new environment variables or Edge Function redeploys needed!

### 1. Push to GitHub
```bash
git push
```

### 2. Run the V2 Step 3 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/011_v2_plushie_room.sql](../supabase/migrations/011_v2_plushie_room.sql) and click **Run**.
   *(Adds `room_theme`, `unlocked_themes`, `room_decor`, `unlocked_decor`, and `total_pets` on `pet_state`, with explicit `authenticated` + `service_role` grants.)*

### 3. Test V2 Step 3 on both iPhones
1. Open the **Pets** tab — see **all 10 kids** hanging out together on the bench and rug with the live time-of-day window!
2. Tap several kids to watch them **hop, pop floating hearts, and speak their personality quips** (and watch the synced `Cuddles` counter rise).
3. Tap **Feed All 10** to trigger the staggered group celebration bounce, and toggle **Close-Up / All 10** to inspect individual outfits.
4. Open **Room Decor** to buy/switch between the 4 cozy room themes and toggle/buy props (*Fairy Lights, Woven Rug, Monstera Plant, Tea Table, Polaroid Shelf, Record Player*) — confirm both phones update live!

---

## V2 Step 2: Daily Question (Blind Reveal & Journal) Setup (1 minute)

No new environment variables or API keys needed!

### 1. Push to GitHub
```bash
git push
```

### 2. Run the V2 Step 2 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/010_v2_daily_question.sql](../supabase/migrations/010_v2_daily_question.sql) and click **Run**.
   *(Creates `daily_question_answers` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.)*

### 3. Redeploy `kristance-scheduler` Edge Function
1. Open **Supabase → Edge Functions → `kristance-scheduler` → Code**.
2. Paste the updated [supabase/functions/kristance-scheduler/index.ts](../supabase/functions/kristance-scheduler/index.ts) and click **Deploy**.
   *(Adds the generic `'daily_question'` push alert: `"kris answered today's question"` — never reveals the answer.)*

### 4. Test V2 Step 2 on both iPhones
1. On **Today**, tap the **Daily Question** strip right below Partner Pulse.
2. Answer from phone 1 → verify your answer appears as **Sealed until partner replies**, and phone 2 gets a generic lock-screen alert + amber **Reply to reveal** pill.
3. Answer from phone 2 → verify **both answers reveal immediately** with confetti, **+2 Cozy Snacks** are awarded once for the day, and the pair appears in **Journal**.

---

## V2 Step 1: Partner Pulse & Gentle Check-Ins Setup (2 minutes)

No new environment variables, no API keys, and **zero GPS/location tracking**! Default temperature unit is **Fahrenheit (°F)** (switchable to °C anytime in **You → Weather & City**).

### 1. Push to GitHub
```bash
git push
```

### 2. Run the V2 Step 1 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/009_v2_pulse_checkins.sql](../supabase/migrations/009_v2_pulse_checkins.sql) and click **Run**.
   *(Adds coarse city/weather preference & encrypted status fields on `profiles`, creates `partner_checkins` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and Realtime sync.)*

### 3. Redeploy `kristance-scheduler` Edge Function
1. Open **Supabase → Edge Functions → `kristance-scheduler` → Code**.
2. Paste the updated [supabase/functions/kristance-scheduler/index.ts](../supabase/functions/kristance-scheduler/index.ts) and click **Deploy**.
   *(Adds the `check_in` event to `notify_partner` with a 30-minute calm cooldown, generic wording only, and 30-day pruning for old check-ins.)*

### 4. Test V2 Step 1 on both iPhones
1. Go to **You → Weather & City** on each phone and pick your city (no GPS permission prompt!).
2. On **Today**, check the **Partner Pulse** strip at the top showing your partner's live local time, weather in **°F** (or **Quiet hours** with a moon icon during sleep hours).
3. Tap the strip to open **Pulse & Check-In**:
   - Set a **Cozy Status** (preset or custom note) and verify it appears live on the other phone.
   - Tap a gentle check-in (like **I miss you** or **Rough day — send hugs**) — confirm it arrives live with a one-tap reply button and sends a generic lock-screen notification (*"Tiff sent a gentle check-in"*, never revealing exact wording).

---

## Partner Activity Push Notifications (Clips, OOTDs & Reactions — 1 minute)

No new SQL migrations or environment variables are required!

### 1. Push to GitHub
```bash
git push
```

### 2. Redeploy the `kristance-scheduler` Edge Function
1. Open **Supabase → Edge Functions → `kristance-scheduler` → Code**.
2. Paste the updated contents of [supabase/functions/kristance-scheduler/index.ts](../supabase/functions/kristance-scheduler/index.ts).
3. Click **Deploy**.
   *(Adds the JWT-authenticated `notify_partner` action for instant, generic alerts when your partner posts a clip, posts an OOTD, or reacts — never includes captions or message text, and respects pause mode and quiet hours.)*

### 3. Quick test on two iPhones
1. Make sure both phones have prompts enabled and are inside their waking hours (not paused).
2. Post a clip, post an OOTD, or send an emoji/voice/note reaction from one phone.
3. Confirm the partner's phone receives a generic notification like *"Tiff shared a new hourly clip"* or *"kris reacted to an outfit"*.

---

## Step 6b: Modal Controls, OOTD Offline Cache, Both-Partner Streaks & Snack Shop (1 minute)

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Step 6b database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/008_step6_streaks_shop.sql](../supabase/migrations/008_step6_streaks_shop.sql) and click **Run**.
   *(Adds `daily_tasks`, `streak_days`, `best_streak_days`, and `last_streak_date` on `pet_state`, with explicit `authenticated` and `service_role` grants.)*

### 3. Re-test checklist (iPhone)
1. **Daily Vlog controls:** Tap **▶ Play Day Vlog** on **Today** — verify **⏮ Prev · ⏸ Pause · 🔊 Sound · ⏭ Next** sit cleanly above the Home Indicator, and pausing shows the translucent **Paused · Tap to resume** pill.
2. **Rewatch back button:** Open an hourly video you posted (via **View mine** or a timeline tile) — confirm the **‹ Back** button sits cleanly in the top-left corner and returns you straight to **Today**.
3. **OOTD & Favorites offline cache:** Open **Kristance** once while online (so background warm-up caches favorited OOTDs + today's clips), turn on Airplane Mode, and open **OOTD → ★ Favorites** and **Today** — favorited photos load offline with `cached` in the viewer subtitle!
4. **Once-a-day OOTD rule:** Post an OOTD today (earns `+2 snacks` & `1/1` OOTD task); deleting and reposting today shows *"Outfit updated! (Daily OOTD reward already claimed)"*.
5. **Both-partner 5-task streak & Snack Shop:** On **Pets**, check the **Both-Partner Daily Streak** card (`OOTD 0/1 · Clips 0/2 · Feeds 0/2`, unlocks at `1d · 3d · 5d · 10d · 15d`) and try buying a skin with Cozy Snacks in **Wardrobe & Shop**!

---

## Step 6 Polish: Per-Kid Outfits & Anti-Cheat Reward Claims (1 minute)

### 1. Push to GitHub
```bash
git push
```

### 2. Run the Step 6 Polish database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/007_step6_pet_upgrades.sql](../supabase/migrations/007_step6_pet_upgrades.sql) and click **Run**.
   *(Adds `plushie_outfits` per-kid outfit map on `pet_state` and the tamper-proof `pet_reward_claims` table with no delete permission for users, blocking delete-and-repost snack farming.)*

### 3. Re-test checklist (iPhone)
1. **Play Day Vlog:** Confirm **‹ Prev · Pause/Play · Sound · Next ›** now stay visible right above the Home Indicator.
2. **Plushie outfits:** Dress **Bows**, **Ellie**, **Chubs**, and **Rogers** in **different outfits** (each kid keeps their own!), and check that bow ties/scarves/glasses/hats fit naturally on each animal.
3. **Anti-cheat rewards:** Try deleting and reposting a clip for the same hour — confirm the toast says *"(Snacks already claimed for this hour)"* instead of granting extra snacks.
4. **Offline tab switching:** Load your tabs once while online, then switch to Airplane Mode and bounce between **Today**, **OOTD**, **Pets**, and **Visit** — cached encrypted items show up right away instead of sticking on `"Loading..."`!

---

## Step 6: Daily Vlog Playback & Final Version 1 Check (No SQL needed!)

### 1. Push Step 6 to GitHub
```bash
git push
```
*(No new SQL migration and no new environment variables are required for Step 6!)*

### 2. Final Version 1 iPhone Checklist (Definition of Done)
1. Force-close and reopen **Kristance** after Cloudflare redeploys (~1 min).
2. **Play Day Vlog:** On the **Today** tab, tap **▶ Play Day Vlog** — confirm clips play in chronological order (morning → night) with the Stories-style progress bar, captions, Prev/Pause/Sound/Next controls, and **"That's the day!"** replay screen.
3. **First-clip reward toast:** Post one new clip and confirm the floating green reward banner appears cleanly right below the top bar (and unlocks your first outfit in **Pets → Wardrobe**!).
4. **Offline check:** Briefly toggle Airplane Mode — confirm the subtle amber **Offline** bar appears and cached clips still play.
5. **Definition of Done review:**
   - Two iPhones paired and see each other's clips within a minute.
   - Prompts arrive only during each person's chosen hours.
   - Pet room and visit countdown stay synced on both phones.
   - Nobody outside your pair can access any content.

For ongoing care (waking Supabase after 7 quiet days, checking free-tier limits, recovery codes), see [docs/UPKEEP.md](UPKEEP.md).

---

## Step 5: Plushie Crew & Rewards Setup (1 minute)

No new environment variables are needed!

### 1. Push Step 5 to GitHub
```bash
git push
```

### 2. Run the Step 5 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/006_step5_pet.sql](../supabase/migrations/006_step5_pet.sql) and click **Run**.
   *(Creates `pet_state` with explicit `authenticated` + `service_role` grants, paired-couple RLS, and live Realtime sync.)*

### 3. Test Step 5 on both iPhones
1. Reopen **Kristance** after Cloudflare redeploys (~1 min).
2. Check **OOTD** & **Today** viewers: **Save to iPhone** and **Delete** now sit right below every photo and video (yours and hers!).
3. Open the **Pets** tab:
   - Tap through all 10 kids (**Rogers, Ellie, Chubs, Snowy, Miffy, Ella, Charles, Pammy, Lanabelle, Bows**) — both phones update live!
   - Tap **Feed Snack** and watch the snack count & `Fed together` counter sync across both phones.
   - Check the **Wardrobe**, then post a clip or OOTD to earn bonus snacks & unlock new outfits (bonus if both post the same day!).
   - When your **Next Visit** date is within 14 days, watch the **suitcase** appear beside your plushie crew and progress as the visit gets closer!

---

## Step 4: Visit Countdown & Outfit of the Day Setup (2 minutes)

No new environment variables are needed!

### 1. Push Step 4 to GitHub
```bash
git push
```

### 2. Run the Step 4 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/005_step4_visit_ootd.sql](../supabase/migrations/005_step4_visit_ootd.sql) and click **Run**.
   *(Adds visit countdown columns + RPC on `couples`, `visit_todos`, `ootd_posts`, `ootd_reactions`, explicit `authenticated` + `service_role` grants, RLS, and Realtime sync.)*

### 3. Optional: Refresh Edge Function for 30-day OOTD cleanup
In **Supabase → Edge Functions → `kristance-scheduler` → Code**, paste the updated [supabase/functions/kristance-scheduler/index.ts](../supabase/functions/kristance-scheduler/index.ts) and click **Deploy** so non-starred OOTD photos are automatically cleaned up after 30 days (while starred favorites stay encrypted forever per Option B!).

### 4. Test Step 4 on both iPhones
1. Wait ~1 minute for Cloudflare Pages to redeploy, then reopen **Kristance**.
2. **Visit tab:** Tap **Set Next Visit**, add a date & optional encrypted label, and verify it displays accurately in **both time zones**. Add, check off, and delete a shared checklist item.
3. **OOTD tab:** Tap **+ Outfit**, take or choose a photo, check the compressed encrypted size (~100–200 KB), and post. Open it to test **emoji reactions**, the **"wear this when I see you"** quick note, **Save to iPhone**, and toggling **★ Star to Keep in Favorites**.
4. Switch to **Calendar** (dots appear on days with outfits; gold dot = favorited!) and **★ Favorites** to see starred fits preserved across days.

---

## Step 3: Hourly Prompts, Waking Hours & 30-Day Cleanup Setup

Everything stays 100% on the free plans. **Never** put `VAPID_PRIVATE_KEY`, `CRON_SECRET`, or `service_role` in Cloudflare Pages or Git.

### 1. Push Step 3 to GitHub
```bash
git push
```

### 2. Generate your VAPID push keys (on your Mac)
```bash
npm run push:vapid
```
This saves both keys in local `.env.local` (ignored by Git) and prints **only the public key**.

### 3. Add the PUBLIC key to Cloudflare Pages
1. Open **Cloudflare Dashboard** → **Workers & Pages** → **kristance** → **Settings** → **Variables and Secrets**.
2. Add:
   - `VITE_VAPID_PUBLIC_KEY` = *(the public key printed above)*
3. Trigger a redeploy (**Deployments** → `...` → **Retry deployment**).

### 4. Run the Step 3 database script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Paste [supabase/migrations/003_step3_prompts.sql](../supabase/migrations/003_step3_prompts.sql) and click **Run**.

### 5. Deploy the `kristance-scheduler` Edge Function & set server secrets
Using the Supabase CLI (or Supabase Dashboard → **Edge Functions** → **Deploy a new function** using `supabase/functions/kristance-scheduler/index.ts`):
```bash
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>
supabase functions deploy kristance-scheduler --no-verify-jwt
```
*(Note: `--no-verify-jwt` is safe here because the function enforces its own auth: user JWT for `test_me`, and `CRON_SECRET` for `hourly_tick` & `cleanup`.)*

Now generate a random secret string for `CRON_SECRET` (e.g. `openssl rand -hex 24`) and add these **Supabase Edge Function secrets** (Dashboard → **Project Settings / Edge Functions → Secrets**, or CLI `supabase secrets set`):
- `VAPID_PUBLIC_KEY` = *(same public key)*
- `VAPID_PRIVATE_KEY` = *(from your local `.env.local` — NEVER commit or share!)*
- `VAPID_SUBJECT` = `mailto:you@example.com`
- `CRON_SECRET` = *(your random secret string)*

### 6. Turn on the free hourly cron job
1. Open [supabase/migrations/004_step3_cron_schedule.sql](../supabase/migrations/004_step3_cron_schedule.sql).
2. Copy its text into **Supabase → SQL Editor → New query** and replace `<YOUR_PROJECT_REF>` and `<YOUR_CRON_SECRET>` **right inside the editor** (do not save real secrets into the repo!).
3. Click **Run**.

### 7. Test Step 3 on both iPhones
1. Force-close and reopen **Kristance** from your Home Screen icon.
2. Go to the **You** tab → **Prompts & Waking Hours**:
   - Check your **Wake up**, **Wind down**, and **Time zone**.
   - Tap **Enable Prompts** → allow notifications.
   - Tap **Send Real Test Push** and confirm `"Hourly prompts are connected!"` arrives from Apple's push servers!
3. Test toggling **Low-key (4/day)** (confirm it previews 4 local hours) and **Pause Until Tomorrow** (confirm the **Today** tab shows the `Prompts are paused · Resume` pill).
4. Set back to **Hourly** / unpaused and wait for the top of an waking hour to confirm an automatic generic prompt arrives (never containing captions or private data).

---

## Step 2: Encrypted Clips & Storage Setup (2 minutes)

No new environment variables are needed — your existing Cloudflare Pages + Supabase setup stays the same!

### 1. Push Step 2 to GitHub
From the `Kristance` folder in Terminal:
```bash
git push
```

### 2. Run the Step 2 database & storage script
1. Open **Supabase** → **SQL Editor** → **New query**.
2. Copy the entire contents of [supabase/migrations/002_step2_clips.sql](../supabase/migrations/002_step2_clips.sql) and paste it in.
3. Click **Run**. You should see **Success. No rows returned**.
   *(This creates the private `couple-media` encrypted storage bucket, `clips` and `clip_reactions` tables, least-privilege grants, strict Row-Level Security, and Realtime sync.)*

### 3. Test Step 2 on both iPhones
1. Wait ~1 minute for Cloudflare Pages to redeploy, then force-close and reopen **Kristance** on both iPhones.
2. On your phone, tap **+ Record** (or the rose **Record 2–4s** tile for the current hour). Record a quick clip, add an optional caption, and tap **Encrypt & Share**.
3. On your partner's phone, confirm your clip appears live on her **Today** timeline (within seconds!), tap it, watch & hear it, and check the `"cached"` label on replay.
4. Send an **emoji reaction** and a **voice note reaction** back and forth.
5. Try **Save to iPhone** (Share Sheet → *Save Video*) and **Delete** on a test clip to confirm deletion works cleanly from both storage and timeline.
6. Check **You → Local Media Cache** to see encrypted clips cached locally (protecting Supabase's 5 GB/month free bandwidth limit).

---

## Step 1: Supabase Free Plan Setup (Sign-in, Pairing & E2EE)

### 1. Push Step 1 to GitHub
From the `Kristance` folder in Terminal:
```bash
git push
```

### 2. Create a free Supabase project
1. Go to [supabase.com](https://supabase.com) and sign in / create a free account (no credit card needed).
2. Click **New project**.
3. Choose:
   - **Name:** `kristance`
   - **Database Password:** generate a strong one and save it in Apple Passwords (you won't need it in the app).
   - **Region:** pick one close to you both (either partner's coast is fine).
   - **Plan:** **Free**.
4. Wait ~1 minute for the project to finish starting.

### 3. Run the Step 1 database setup script
1. In the Supabase left sidebar, click **SQL Editor** → **New query**.
2. Open [supabase/migrations/001_step1_auth_pairing.sql](../supabase/migrations/001_step1_auth_pairing.sql) in your project, copy the entire file, and paste it into the SQL Editor.
3. Click **Run**. You should see **Success. No rows returned**.
   *(This creates the `couples`, `profiles`, and `encrypted_pings` tables, enables Row-Level Security, turns on Realtime, and installs the hard 2-user sign-up lock.)*

### 4. Turn off email confirmation (important for iPhone Home Screen!)
1. In Supabase left sidebar, click **Authentication** → **Sign In / Providers** (or **Providers**) → **Email**.
2. Toggle **Confirm email** to **OFF**.
3. Click **Save**.
   *(Why: Supabase's free plan limits emails to 2 per hour, and confirmation links open in Safari instead of your Home Screen app. Our hard 2-user database trigger and one-time pairing code keep sign-ups locked to just the two of you.)*

### 5. Add the two PUBLIC keys to Cloudflare Pages
1. In Supabase, go to **Project Settings** (gear icon) → **API** (or **API Keys**).
2. Copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key** *(starts with `eyJ...` or `sb_publishable_...`)*
   > **Security warning:** NEVER copy or paste the `service_role` / `secret` key anywhere in Cloudflare Pages, code, or GitHub!
3. Open **Cloudflare Dashboard** → **Workers & Pages** → **kristance** → **Settings** → **Environment variables** (or **Variables and Secrets**).
4. Add both variables (for **Production**):
   - `VITE_SUPABASE_URL` = *(your Project URL)*
   - `VITE_SUPABASE_ANON_KEY` = *(your anon public key)*
5. Go to **Deployments** in Cloudflare Pages → click the `...` menu on the latest deployment → **Retry deployment** (so Cloudflare rebuilds the app with the new variables).

### 6. Test Step 1 on both iPhones
1. Open **Kristance** from your **Home Screen icon** (you may need to close/reopen it once to pick up the update).
2. **Account 1 (you):** Create your account with your name, email, and password (8+ chars).
3. **Account 2 (your girlfriend):** Have her open the Cloudflare Pages URL in Safari, **Add to Home Screen**, open from her Home Screen icon, and create her account.
   *(Tip: if either of you tests a 3rd email in a private tab, sign-up should be blocked!)*
4. **Pair long-distance:**
   - On your phone, tap **Invite Partner** → **Create One-Time Pairing Invite**.
   - Either show the QR code over FaceTime (she taps **Join Partner → Scan QR Code**), **OR** tap **Copy Pairing Code** / **Copy Link** and send it via iMessage/Signal (she pastes it right inside **Join Partner** in her Home Screen app).
5. Both phones should unlock into the **Home Screen** with the green **End-to-End Encrypted** badge showing the **exact same Key ID** (`XXXX-XXXX`).
6. **Save your recovery code** (in Apple Passwords or a safe note) and tap **I saved it safely**.
7. **Send an Encrypted Hello** between both phones! Tap **Server view** on any message to confirm Supabase only stores scrambled `ciphertext` and `iv`.
8. *(Optional)* In **Settings**, check **"Also clear local encryption key when signing out"**, sign out, sign back in, and test unlocking with your `KRIS-...` recovery code!

---

## Step 0 Reference: Cloudflare Pages Setup

1. Create a free account at [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up).
2. Go to **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Select the private **`krissutantio/kristance`** repository.
4. Set:
   - **Project name:** `kristance`
   - **Production branch:** `main`
   - **Framework preset:** `None` (or `React (Vite)`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
5. Click **Save and Deploy**.

*(Note: The Step 0 Hardware Check screen is still accessible anytime under **Settings → iPhone Hardware Check**.)*

---

## Optional: Local Apple Push (APNs) test from your Mac

1. Run `npm run push:vapid` (creates gitignored `.env.local` and prints only the public key).
2. Inside the **Hardware Check** screen → **Remote Apple Push Test (Optional)**, paste the public key.
3. Tap **Subscribe to Apple Push** → **Copy Subscription JSON**.
4. On your Mac, run `pbpaste | npm run push:test` (or pass `.tmp-push-sub.json`).
