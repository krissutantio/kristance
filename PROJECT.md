# Project brief: long-distance couple app

Draft for the build agent · December 23, 2026

## Goal

Build a free, private, easy-to-maintain iPhone web app for two people in a long-distance relationship. It should help them feel part of each other’s day, have something to care for together and look forward to the next visit. It must feel warm and low-pressure, never like monitoring.

## Users

Exactly two users, paired by a one-time invite code. There are no public profiles, feeds or discovery. The two may be in different time zones.

## Version 1 features

### Hourly vlogs

- Prompt each person hourly, only during the waking hours they set in their own local time.
- Record a 2–4 second clip in the app, with an optional caption.
- Show both people’s clips side by side and play them back in order as one daily vlog, on the phone.
- A missed hour shows a neutral “busy or asleep” card.
- Partners can react with an emoji or a short voice note.
- Include a low-key mode with a few prompts a day, and a way to pause prompts.

### Shared virtual pet

- One pet, visible and synced for both people.
- Posting clips earns food and outfits, with a bonus when both post that day.
- The pet never dies or gets sick. When neglected, it naps.

### Countdown to the next visit

- Either person can set or change the date, shown correctly in both time zones.
- A shared list of things to do together, which can be checked off.
- The pet starts packing a suitcase as the date approaches.
- If no date is set, show a friendly prompt to plan one.

### Outfit of the day (OOTD)

- Each person can post one outfit photo a day, shown side by side with their partner’s.
- React with an emoji or a short note, such as “wear this when I see you.”
- Keep a private calendar of past outfits, with favorites to revisit.
- Posting earns the pet an outfit item.
- Photos are compressed and encrypted like clips. They leave the server after 30 days unless saved to our phones first.

## Later ideas (do not build yet)

- Partner’s local time, weather and status
- Daily question with answers revealed after both reply
- Gentle check-in buttons such as “I miss you” or “rough day”
- Open-when capsules, memory map, doodle widget and shared watch or listen queue
- Keepsake video after each visit
- Per-partner interaction counter (kiddo cuddles, feeds, care & app moments) with a friendly weekly competition

## Technical direction

These are proposed defaults, open to change:

- A web app (PWA) that we add to our iPhone Home Screens from Safari. No App Store, TestFlight or Apple developer account.
- Web Push for notifications, which needs iOS 16.4 or later and the app added to the Home Screen.
- Supabase free plan for sign-in, database, sync, scheduled prompts and encrypted clip storage, plus a free static web host.
- Stay within the free plan’s 1 GB of file storage and 5 GB of monthly bandwidth. Keep clips under about 1 MB and delete them from the server after 30 days, with an option to save them to our phones first.
- Free projects pause after 7 days without activity. Document how to restore it.
- Keep dependencies few and write a short plain-English upkeep guide. Never enable paid billing.

## Privacy and safety

- Privacy is a top priority. Encrypt clips, captions and voice notes end to end on the phone, so the server only stores unreadable data.
- Pair in person by scanning a code that shares the encryption key. Provide a recovery code, because losing every key means losing the content.
- Only our two accounts can access our data, and sign-ups close after pairing.
- Notifications never include message or caption text.
- No location tracking, ads, analytics or third-party trackers.
- Either of us can delete clips, unpair or delete an account.

## Build order

1. Sign-in and pairing
2. Recording, uploading and viewing clips
3. Prompts, waking hours and time zones
4. Countdown, shared list and outfit of the day
5. Virtual pet and rewards
6. Daily playback and polish

## Definition of done

- Two iPhones can pair and see each other’s clips within a minute of upload on a normal connection.
- Prompts arrive only during each person’s chosen hours.
- Pet and countdown stay in sync on both phones.
- Nobody outside the pair can access any content.

## Instructions for the agent

Before coding, ask for our iOS versions, the app name and the pet style. First test camera recording and notifications in a Home Screen web app on a real iPhone. Then build one step at a time and show a working result after each. Tell us before anything would cost money or weaken privacy.
