# Gig Finder

A simple, phone-friendly app for a DJ to track venues and festivals to get gigs at.
Built with Next.js and Supabase.

## Set up

1. **Create the table.** In your Supabase project, open **SQL Editor**, paste in
   everything from `supabase/schema.sql`, and click **Run**.
2. **Add your keys.** Copy `.env.example` to `.env.local` and fill in your project URL
   and anon key (Supabase: **Project Settings → API**). If you host the app (e.g. on
   Vercel), add the same two variables in the host's environment settings.
3. **Create your login.** In Supabase, go to **Authentication → Users → Add user →
   Create new user**. Enter your email and a password, and tick **Auto Confirm User**.
4. **Stop strangers signing up.** In Supabase, go to **Authentication → Sign In / Providers**
   and turn off **Allow new users to sign up**. The app has no sign-up page, but this
   closes the door completely.
5. **Run it.**

   ```bash
   npm install
   npm run dev
   ```

   Then open http://localhost:3000.

## Privacy

You log in with an email and password. The database only lets a logged-in user see
and change their own entries, so anyone else who finds the app sees just the login screen.

## Finding venues

Tap **Find**, type a city and choose Clubs, Music venues and/or Bars & pubs. The app
searches OpenStreetMap, a free public map database, and lists what it finds with any
contact details the map has. Tick the ones you want and tap **Add to list**: they're
added as "To contact".

Map data is added by volunteers, so emails are rare and some venues may be missing or
out of date. Venue data © OpenStreetMap contributors.

## Emailing venues

Tap **Email template** at the bottom of the page and write your pitch once. Use
`{venue}`, `{city}` and `{type}` and they're filled in for each venue. Then tap
**Email** on any venue with an email address: your own email app opens with the
message ready to check and send. Afterwards the app offers to mark the venue
"Contacted" and set a follow-up date.
