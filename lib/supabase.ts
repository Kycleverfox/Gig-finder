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

export type Template = {
  id: string;
  name: string;
  subject: string;
  body: string;
  position: number;
};

const SIGN_OFF = `

You can hear my latest mix here: [link]
Instagram: [@yourhandle]

Thanks,
[Your name]
[Phone number]`;

// Starting points for brand-new accounts. Edit them in the app.
export const STARTER_TEMPLATES: Omit<Template, "id" | "position">[] = [
  {
    name: "Cosmic Sleazecake",
    subject: "Cosmic Sleazecake – club night at {venue}?",
    body:
      `Hi {venue} team,

I run Cosmic Sleazecake, a club night playing [genres]. We'd love to bring a night to {venue} and think it would be a great fit for your crowd in {city}.

[A line about the night: crowd size, past venues, vibe.]

Would you be open to talking about a date?` + SIGN_OFF,
  },
  {
    name: "Festivals",
    subject: "DJ booking enquiry – {venue}",
    body:
      `Hi {venue} team,

I'm a DJ playing [genres] and I'd love to be considered for this year's line-up.

[Recent gigs / highlights.]

Is there a booking or application process I should follow?` + SIGN_OFF,
  },
  {
    name: "Support slot",
    subject: "Support / warm-up DJ – {venue}",
    body:
      `Hi {venue} team,

I'm a DJ based in [your city] playing [genres]. I'd love to play a support or warm-up slot at {venue}, whenever you have headliners in that sound.

[Recent gigs / who you've supported.]

Would you keep me in mind for upcoming dates?` + SIGN_OFF,
  },
];

// Swap {venue}, {city} and {type} for the venue's details.
export function fillTemplate(text: string, venue: Pick<Venue, "name" | "city" | "type">) {
  return text
    .replace(/\{venue\}/gi, venue.name)
    .replace(/\{city\}/gi, venue.city || "your city")
    .replace(/\{type\}/gi, venue.type.toLowerCase());
}

export function mailtoFor(venue: Venue, t: Pick<Template, "subject" | "body">) {
  const subject = encodeURIComponent(fillTemplate(t.subject, venue));
  const body = encodeURIComponent(fillTemplate(t.body, venue));
  return `mailto:${encodeURIComponent(venue.email)}?subject=${subject}&body=${body}`;
}

// Which template fits a venue best (used to highlight a suggestion).
export function suggestedTemplate(templates: Template[], venue: Venue) {
  const want = venue.type === "Festival" ? /festival/i : null;
  return want ? templates.find((t) => want.test(t.name)) ?? null : null;
}

// Ways to open a filled-in email: the device's email app, or webmail in the browser.
export function composeLinks(venue: Venue, t: Pick<Template, "subject" | "body">) {
  const to = venue.email;
  const subject = fillTemplate(t.subject, venue);
  const body = fillTemplate(t.body, venue);
  const q = (params: Record<string, string>) =>
    Object.entries(params)
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join("&");
  return {
    subject,
    body,
    mailto: mailtoFor(venue, t),
    gmail: `https://mail.google.com/mail/?${q({ view: "cm", fs: "1", to, su: subject, body })}`,
    outlook: `https://outlook.office.com/mail/deeplink/compose?${q({ to, subject, body })}`,
  };
}
