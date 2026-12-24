# Kristance Upkeep Guide (Plain English)

This short guide keeps **Kristance** free, private, and running smoothly for the two of you—no engineering jargon required.

---

## 1. If Supabase pauses after 7 days of no activity

On Supabase's free plan, a project automatically pauses if nobody uses it for 7 straight days. **None of your data is deleted!**

To wake it back up (~2 minutes):
1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) and sign in.
2. Click your **`kristance`** project.
3. Click the green **Restore project** button and wait ~1–2 minutes until status says **Healthy**.
4. Force-close and reopen **Kristance** on your iPhone — everything comes right back.

*(Daily use keeps it awake automatically!)*

---

## 2. Staying on the $0 free plan forever

- **Cloudflare Pages:** Free with unlimited static bandwidth. No credit card needed.
- **Supabase Free Limits:**
  - **1 GB file storage:** Your 4s clips average **~532 KB**, voice notes **~18 KB**, and compressed OOTD photos **~100–200 KB**. Our nightly `04:00 UTC` cleanup removes regular clips, voice notes, and **non-starred** OOTDs after **30 days**. Starred OOTD favorites stay encrypted forever (100 favorites ≈ 15 MB — barely 1.5% of 1 GB!).
  - **5 GB monthly bandwidth:** Watched clips and photos stay cached encrypted on your iPhone (`80 MB` rolling cap), so replaying clips and watching your **Play Day Vlog** costs zero extra server bandwidth.
- Check usage anytime in **Supabase → Project Settings → Usage**. **Never turn on paid billing.**

---

## 3. Keeping your encryption key safe

All clips, photos, captions, notes, voice notes, and checklist items are encrypted end to end on your phones. **Supabase cannot read or recover them.**

- Open **You → Recovery Code → Reveal Recovery Code** and store a copy in **Apple Passwords** (or another safe place).
- If you get a new iPhone or iOS ever clears local web app storage, sign in and enter your `KRIS-...` recovery code (or ask your partner to read it from **You → Recovery Code**).
- *Important:* If **both** phones lose their local key **and** the recovery code is lost, older encrypted content cannot be recovered.

---

## 4. Push notification checkup

If hourly prompts ever stop arriving:
1. Open **You → Prompts & Waking Hours**:
   - Check **Pause all prompts** isn't toggled on.
   - Confirm your **Wake up**, **Wind down**, and **Time zone**.
   - Tap **Refresh Push Token**, then **Send Real Test Push**.
2. In **iPhone Settings → Notifications → Kristance**, make sure **Allow Notifications** is on (and check Focus / Do Not Disturb).
3. In **Supabase → Edge Functions → `kristance-scheduler` → Logs**, check for any recent errors.
4. Confirm the hourly cron job (`kristance-hourly-prompts`) exists in **Supabase → Database → Cron Jobs** (or SQL Editor: `select * from cron.job;`).

---

## 5. Saving favorites & deleting / unpairing

- **Save to iPhone:** Tap any clip or OOTD → **Save to iPhone** → Share Sheet → **Save Video** / **Save Image** (Apple requires the Share Sheet for all web apps).
- **Clear phone cache:** **You → Local Media Cache → Clear Cached Clips** (frees phone space without deleting anything from the server).
- **Unpair or delete account:** Available anytime under **You → Privacy & Account Controls**. Deleting an account permanently removes your login, unpairs both phones, and deletes server-side encrypted data.

---

## 6. Shipping future updates

Whenever you change or add features later:
1. Run `npm test && npm run build` to verify everything passes.
2. Push to GitHub (`git push`).
3. Cloudflare Pages automatically rebuilds and updates both iPhones within ~1 minute (force-close and reopen the Home Screen icon to grab updates instantly).
