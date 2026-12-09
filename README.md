# Gig Finder

A simple, phone-friendly app for a DJ to track venues and festivals to get gigs at.
Built with Next.js and Supabase.

## Set up

1. **Create the table.** In your Supabase project, open **SQL Editor**, paste in
   everything from `supabase/schema.sql`, and click **Run**.
2. **Add your keys.** Copy `.env.example` to `.env.local` and fill in your project URL
   and anon key (Supabase: **Project Settings → API**). If you host the app (e.g. on
   Vercel), add the same two variables in the host's environment settings.
3. **Run it.**

   ```bash
   npm install
   npm run dev
   ```

   Then open http://localhost:3000.

## A note on privacy

The app has no login. Anyone who has the app's address can see and edit your list,
so keep the address to yourself.
