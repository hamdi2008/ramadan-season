# Ramadan Season: the user journey

The app is built around one question each day: *what am I doing today, and did I do it?*
Everything else appears only when the journey reaches it.

## Principles

- **No sign-up to start.** Open the link and begin. Data lives on the phone.
- **Ask for things at the moment they make sense,** not up front.
- **Two places only:** **Today** and **My season** (past weeks, recaps, settings).
- **The app moves people along.** It tells them when a week ends, when a new month starts, and when Ramadan is close.
- **Everything is the user's choice.** Examples are offered only when asked for.

## The journey

| # | Moment | The person is thinking | The app gives them |
|---|---|---|---|
| 1 | **First open** (Rajab or later) | "What is this? Is it for me?" | One sentence on what it does, then **Set up my season**. Also a sample journey to look around. |
| 2 | **Setup** (under 2 minutes) | "What do I want from this Ramadan?" | Life areas, then one blank page per area to write goals ("Need ideas?" on request), then an optional "anything else", then the intention. |
| 3 | **Right after setup** | "Will this still be here?" | **Keep it on your phone:** a card with simple steps to add the app to the home screen (iPhone and Android). It can be dismissed and is shown again later. |
| 4 | **Every day** (about 30 seconds) | "What am I doing today?" | Today: the few things to do and a tick for each, plus one line such as "Ramadan in 42 days". Getting-ready tasks sit here until Ramadan. |
| 5 | **End of each week** | "How did this week go?" | A short look-back card: what went well, what to adjust. Optional measures live here. |
| 6 | **A new month starts** | "Shaʿban is here." | A card that says what steps up this month. |
| 7 | **Ramadan** | "This is the main event." | The same daily tick. A push for the last 10 nights. |
| 8 | **After the first weeks of use** | "This is useful." | **Keep your seasons safe:** an optional sign-in with a 6-digit email code (no password; a code works inside a home-screen app, a link does not), so the data is saved and works on any phone. |
| 9 | **Eid and Shawwal** | "How did I do? What do I keep?" | Pick one or two habits to carry on, then the season recap. Sign-in or a backup is offered again here: "Keep this season for next Ramadan." |
| 10 | **Next year** | "Did I grow?" | The new season next to past seasons. |

## Keeping data

- **Default:** on the phone only. No account and nothing sent anywhere.
- **Risk:** iPhone Safari can delete a website's data after about 7 days without a visit. A new phone or a cleared browser also starts from zero.
- **Protection, in order:**
  1. Add to home screen (step 3)
  2. Optional sign-in with an email code (steps 8 and 9)
  3. Back up / Restore file in Settings, for people who don't want an account
- **Sign-in is never required.** It is offered after the person has seen the value, and can always be said no to.
- **Privacy:** the user's data belongs to them. Signing out or erasing removes it from the phone. Deleting the account removes it from the server.

## What changes from the current app

Done (first pass):
- Five tabs became two: **Today** and **My season**. My season is a list of pages: This week, This month, How it's growing, Recaps, Getting ready, Measurements, Settings.
- Today lost the Day/Week/Month/Season switch. Getting-ready tasks due soon already show there.
- Recaps open after the first week.
- Today shows **at most one card at a time**, in this order: new month, week look-back (Sunday to Tuesday), add to home screen, keep your seasons safe (after 14 days, or in Shawwal).
- The Shawwal card leads to "choose what to keep" and to the season recap.

Still to do:
- ~~Email sign-in with Supabase~~ Done: code by email (sent through Resend), saved to a `seasons` table with row level security. The newer copy wins when the app opens; if both phone and account have a season at sign-in, the person chooses.
- Measures inside the weekly look-back.
