# Setup Guide (Step 0)

This guide walks you through putting **Kristance** on a free HTTPS link using **Cloudflare Pages**, installing it on your iPhone, and running the Step 0 hardware checks. No credit card is required.

---

## 1. Push Step 0 to GitHub

From the `Kristance` folder in Terminal:

```bash
git push -u origin main
```

Your code stays private inside `https://github.com/krissutantio/kristance`.

---

## 2. Create a free Cloudflare Pages site

1. Go to [dash.cloudflare.com/sign-up](https://dash.cloudflare.com/sign-up) and create a free account (no payment method needed).
2. In the left sidebar, click **Workers & Pages**.
3. Click **Create** → choose the **Pages** tab → click **Connect to Git**.
4. Authorize Cloudflare to access GitHub, then select **Only select repositories** and choose **kristance**.
5. Click **Begin setup** and enter these exact settings:
   - **Project name:** `kristance` *(gives you a free link like `https://kristance.pages.dev`)*
   - **Production branch:** `main`
   - **Framework preset:** `Vite` *(or `None` — the two fields below are what matter)*
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
6. Leave Environment variables empty for now (no secret keys needed for Step 0).
7. Click **Save and Deploy**.

Cloudflare will build the site in about a minute and give you an `https://...pages.dev` URL. Every future `git push` to `main` automatically updates that URL.

---

## 3. Add Kristance to your iPhone Home Screen

iPhone only allows Home Screen notifications (and full-screen camera feel) when opened from the Home Screen icon:

1. Open your Cloudflare Pages URL in **Safari** on your iPhone (iOS 26+).
2. Tap the **Share** button (square with an up arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Confirm the name is **Kristance** and tap **Add**.
5. Close Safari and open **Kristance** from its new Home Screen icon.

---

## 4. Run the Step 0 iPhone checks

Inside the Home Screen app:

1. **Video Clip Check:**
   - Try recording a 2–4 second clip on **Balanced (480p)** first.
   - Check that the preview is right-side up (front camera mirrored, back camera normal), plays back with sound, and note the **file size** (green = under 1 MB).
   - If Balanced is over 1 MB, also try **Compact (360p)**.
   - Tap **Flip Camera** and test the other lens.
   - Tap **Save to iPhone** to confirm the Share Sheet lets you save the video.
2. **Voice Note Check:**
   - Record a short 5–10 second voice note, play it back, and check the KB size.
3. **Notification Check:**
   - Tap **Enable Notifications** → **Allow**.
   - Tap **Send Test Now** and confirm the alert appears.
   - Tap **Send in 5s (Lock-Screen Test)** and **immediately lock your iPhone**. Wait ~5 seconds and confirm it wakes/shows on the Lock Screen.
4. **Test Summary:**
   - Tap **Copy Test Report** at the bottom and paste the text back into chat so we can lock in the exact video preset and format for Step 1+.

---

## 5. Optional: Full Apple Push (APNs) remote test from your Mac

If you also want to prove a real server-to-iPhone push goes through Apple's servers right now:

1. On your Mac, run:
   ```bash
   npm run push:vapid
   ```
   This saves your temporary public and private keys to `.env.local` (which Git ignores) and prints **only the public key**.
2. Open **Remote Apple Push Test (Optional)** in Kristance on your iPhone and paste that **public key** into the input box (or add it as `VITE_VAPID_PUBLIC_KEY` in Cloudflare Pages → Settings → Environment variables and redeploy).
   > **Important:** Never put `VAPID_PRIVATE_KEY` in Cloudflare Pages or commit `.env.local` to Git.
3. Tap **Subscribe to Apple Push**, then tap **Copy Subscription JSON**.
4. Send that JSON to your Mac (e.g., Universal Clipboard, AirDrop, or save it in `.tmp-push-sub.json`, which Git ignores) and run:
   ```bash
   npm run push:test -- .tmp-push-sub.json
   ```
   Or if it's on your Mac clipboard:
   ```bash
   pbpaste | npm run push:test
   ```
5. Confirm the `"Remote push worked!"` notification arrives on your iPhone!
