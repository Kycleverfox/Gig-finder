import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
// Supabase calls this the "anon" key on older projects and the
// "publishable" key on newer ones. Either name works.
const anonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isConfigured = Boolean(url && anonKey);

export const supabase = isConfigured ? createClient(url!, anonKey!) : null;

export const TYPES = ["Club", "Bar", "Festival", "Event", "Other"] as const;
export const STATUSES = ["To contact", "Contacted", "Replied", "Booked"] as const;

export type VenueType = (typeof TYPES)[number];
export type Status = (typeof STATUSES)[number];

export type Venue = {
  id: string;
  name: string;
  city: string;
  type: VenueType;
  link: string;
  status: Status;
  notes: string;
  follow_up_date: string | null;
  created_at: string;
};
