import { createClient } from "@supabase/supabase-js";

// Tidy up values pasted into a host's settings: drop spaces, quote marks,
// and an accidental "NAME=" in front of the value.
function clean(value: string | undefined) {
  if (!value) return "";
  let v = value.trim();
  const eq = v.indexOf("=");
  if (/^[A-Z_]+=/.test(v) && eq > -1) v = v.slice(eq + 1).trim();
  return v.replace(/^["']|["']$/g, "").trim();
}

function validUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
// Supabase calls this the "anon" key on older projects and the
// "publishable" key on newer ones. Either name works.
const anonKey = clean(
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);

// Explains what is missing or wrong, so the app can show it on screen.
export const configProblem: string | null = !url
  ? "NEXT_PUBLIC_SUPABASE_URL is missing."
  : !validUrl(url)
    ? "NEXT_PUBLIC_SUPABASE_URL doesn't look like a web address. It should start with https:// and end with .supabase.co"
    : !anonKey
      ? "The Supabase key is missing. Add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY)."
      : /[^\x21-\x7E]/.test(anonKey) || anonKey.length < 30
        ? "The Supabase key doesn't look right: it's too short or contains spaces or special characters such as \u2026. Copy the full key again from Supabase (Connect button) and paste it in."
        : null;

export const isConfigured = configProblem === null;

export const supabase = isConfigured ? createClient(url, anonKey) : null;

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
  email: string;
  status: Status;
  notes: string;
  follow_up_date: string | null;
  created_at: string;
};

export type EmailTemplate = {
  email_subject: string;
  email_body: string;
  follow_up_days: number;
};

export const DEFAULT_TEMPLATE: EmailTemplate = {
  email_subject: "DJ booking enquiry – {venue}",
  email_body: `Hi {venue} team,

I'm a DJ based in [your city] playing [your genres]. I'd love to play at {venue} and wanted to introduce myself.

You can hear my latest mix here: [link]
Instagram: [@yourhandle]

Would you be open to having me on a future night? Happy to send more info.

Thanks,
[Your name]
[Phone number]`,
  follow_up_days: 7,
};

// Swap {venue}, {city} and {type} for the venue's details.
export function fillTemplate(text: string, venue: Pick<Venue, "name" | "city" | "type">) {
  return text
    .replace(/\{venue\}/gi, venue.name)
    .replace(/\{city\}/gi, venue.city || "your city")
    .replace(/\{type\}/gi, venue.type.toLowerCase());
}

export function mailtoFor(venue: Venue, t: EmailTemplate) {
  const subject = encodeURIComponent(fillTemplate(t.email_subject, venue));
  const body = encodeURIComponent(fillTemplate(t.email_body, venue));
  return `mailto:${encodeURIComponent(venue.email)}?subject=${subject}&body=${body}`;
}
