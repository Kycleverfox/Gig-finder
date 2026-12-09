"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase, type Venue, type VenueType } from "@/lib/supabase";

// Searches OpenStreetMap (free public map data) for venues in a city.
// Step 1: Nominatim turns the city name into a map area.
// Step 2: Overpass lists the clubs/bars/music venues inside that area.

type Category = { key: string; label: string; tags: [string, string][]; on: boolean };

const CATEGORIES: Category[] = [
  { key: "club", label: "Clubs", tags: [["amenity", "nightclub"]], on: true },
  { key: "music", label: "Music venues", tags: [["amenity", "music_venue"]], on: true },
  { key: "bar", label: "Bars & pubs", tags: [["amenity", "bar"], ["amenity", "pub"]], on: false },
];

type Found = {
  key: string;
  name: string;
  city: string;
  type: VenueType;
  website: string;
  instagram: string;
  email: string;
  phone: string;
};

type OsmElement = { type: string; id: number; tags?: Record<string, string> };

function typeFor(tags: Record<string, string>): VenueType {
  if (tags.amenity === "nightclub") return "Club";
  if (tags.amenity === "bar" || tags.amenity === "pub") return "Bar";
  return "Other";
}

function instagramFrom(value: string | undefined) {
  if (!value) return "";
  const v = value.trim();
  const m = v.match(/instagram\.com\/([^/?#\s]+)/i);
  if (m) return `@${m[1]}`;
  if (/^https?:\/\//i.test(v)) return v;
  return v.startsWith("@") ? v : `@${v}`;
}

function firstOf(tags: Record<string, string>, keys: string[]) {
  for (const k of keys) if (tags[k]) return tags[k].split(";")[0].trim();
  return "";
}

// The free venue database (Overpass) runs on a few volunteer servers.
// If one is down or busy, try the next.
const OVERPASS_SERVERS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

const SERVICE_DOWN =
  "The free map service isn't answering properly right now. This happens now and then; try again in a few minutes.";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The servers ask callers to wait and retry when they're busy, doubling the
// wait each time. Three rounds: right away, after 3s, then after 6s.
async function runOverpass(query: string, onRetry: (msg: string) => void): Promise<OsmElement[]> {
  const delays = [0, 3000, 6000];
  for (let round = 0; round < delays.length; round++) {
    if (delays[round]) {
      onRetry(`Map service is busy, trying again (${round + 1} of ${delays.length})…`);
      await wait(delays[round]);
    }
    const elements = await tryServers(query);
    if (elements) return elements;
  }
  throw new Error(SERVICE_DOWN);
}

async function tryServers(query: string): Promise<OsmElement[] | null> {
  for (const server of OVERPASS_SERVERS) {
    try {
      const res = await fetch(server, { method: "POST", body: new URLSearchParams({ data: query }) });
      if (!res.ok) continue;
      // Overpass sometimes replies "OK" with an error page or an error note
      // instead of results, so check there really is a list of places.
      const data = JSON.parse(await res.text());
      if (Array.isArray(data?.elements)) return data.elements;
    } catch {
      // Network problem or not JSON: try the next server.
    }
  }
  return null;
}

async function search(
  city: string,
  categories: Category[],
  onRetry: (msg: string) => void
): Promise<{ place: string; found: Found[] }> {
  let places: {
    osm_type: string;
    osm_id: number;
    name: string;
    display_name: string;
    boundingbox: [string, string, string, string];
  }[];
  try {
    const geo = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(city)}`,
      { headers: { Accept: "application/json" } }
    );
    if (!geo.ok) throw new Error();
    places = await geo.json();
  } catch {
    throw new Error(SERVICE_DOWN);
  }
  if (!Array.isArray(places) || places.length === 0)
    throw new Error(`Couldn't find a place called "${city}". Check the spelling, or add the country, e.g. "Brighton, UK".`);

  // Use the best match. If it has a proper boundary, search inside it;
  // otherwise search the box around it.
  const place = places[0];
  const placeName = place.name || city;
  const [s, n, w, e] = place.boundingbox;
  const useArea = place.osm_type === "relation";
  const filter = useArea ? `(area.a)` : `(${s},${w},${n},${e})`;

  const lines = categories
    .flatMap((c) => c.tags)
    .map(([k, v]) => `nwr["${k}"="${v}"]["name"]${filter};`)
    .join("");
  const query = `[out:json][timeout:30];${useArea ? `area(id:${3600000000 + place.osm_id})->.a;` : ""}(${lines});out tags 300;`;

  const elements = await runOverpass(query, onRetry);

  const seen = new Set<string>();
  const found: Found[] = [];
  for (const el of elements) {
    const tags = el.tags ?? {};
    const name = tags.name?.trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    found.push({
      key: `${el.type}/${el.id}`,
      name,
      city: tags["addr:city"] || placeName,
      type: typeFor(tags),
      website: firstOf(tags, ["website", "contact:website", "url"]),
      instagram: instagramFrom(tags["contact:instagram"] || tags["instagram"]),
      email: firstOf(tags, ["email", "contact:email"]),
      phone: firstOf(tags, ["phone", "contact:phone"]),
    });
  }

  // Venues with contact details first, then A–Z.
  const score = (f: Found) => (f.email ? 2 : 0) + (f.website || f.instagram ? 1 : 0);
  found.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
  return { place: place.display_name || placeName, found };
}

export default function FindSheet({
  existing,
  onClose,
  onAdded,
}: {
  existing: Venue[];
  onClose: () => void;
  onAdded: (venues: Venue[]) => void;
}) {
  const [city, setCity] = useState("");
  const [cats, setCats] = useState(CATEGORIES);
  const [results, setResults] = useState<Found[] | null>(null);
  const [placeLabel, setPlaceLabel] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const already = useMemo(() => new Set(existing.map((v) => v.name.trim().toLowerCase())), [existing]);

  async function runSearch(e: React.FormEvent) {
    e.preventDefault();
    const chosen = cats.filter((c) => c.on);
    if (!city.trim() || chosen.length === 0) return;
    setBusy(true);
    setError(null);
    setResults(null);
    setPicked(new Set());
    try {
      setProgress("");
      const { place, found } = await search(city.trim(), chosen, setProgress);
      setPlaceLabel(place);
      setResults(found);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    }
    setBusy(false);
    setProgress("");
  }

  function toggle(key: string) {
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function addPicked() {
    if (!supabase || !results) return;
    const rows = results
      .filter((f) => picked.has(f.key))
      .map((f) => ({
        name: f.name,
        city: f.city,
        type: f.type,
        link: f.website || f.instagram,
        email: f.email,
        status: "To contact",
        notes: [
          f.website && f.instagram ? `Instagram: ${f.instagram}` : "",
          f.phone ? `Phone: ${f.phone}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      }));
    if (rows.length === 0) return;
    setBusy(true);
    const { data, error } = await supabase.from("venues").insert(rows).select();
    setBusy(false);
    if (error) return setError(error.message);
    onAdded((data as Venue[]) ?? []);
  }

  const addable = results?.filter((f) => !already.has(f.name.toLowerCase())) ?? [];
  const allPicked = addable.length > 0 && addable.every((f) => picked.has(f.key));

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2 className="sheet-title">Find venues</h2>

        <form className="find-form" onSubmit={runSearch}>
          <label>
            City or town
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Manchester"
              autoFocus
              required
            />
          </label>
          <div className="find-cats">
            {cats.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`chip ${c.on ? "active" : ""}`}
                aria-pressed={c.on}
                onClick={() => setCats((cs) => cs.map((x) => (x.key === c.key ? { ...x, on: !x.on } : x)))}
              >
                {c.label}
              </button>
            ))}
          </div>
          <button className="btn primary" type="submit" disabled={busy || !cats.some((c) => c.on)}>
            {busy && !results ? "Searching… (can take 30 seconds)" : "Search"}
          </button>
        </form>

        {busy && progress && <p className="find-place">{progress}</p>}

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        {results && placeLabel && (
          <p className="find-place">
            Searched: {placeLabel}. Wrong place? Add the country, e.g. &ldquo;Brighton, UK&rdquo;.
          </p>
        )}

        {results && results.length === 0 && (
          <p className="muted">No venues found there. Try a bigger city nearby, or tick Bars &amp; pubs.</p>
        )}

        {results && results.length > 0 && (
          <>
            <div className="find-head">
              <span className="muted">
                {results.length} found · {picked.size} selected
              </span>
              <button
                type="button"
                className="link-btn"
                onClick={() => setPicked(allPicked ? new Set() : new Set(addable.map((f) => f.key)))}
              >
                {allPicked ? "Clear" : "Select all"}
              </button>
            </div>
            <ul className="find-list">
              {results.map((f) => {
                const inList = already.has(f.name.toLowerCase());
                return (
                  <li key={f.key}>
                    <label className={`find-item ${inList ? "in-list" : ""}`}>
                      <input
                        type="checkbox"
                        checked={picked.has(f.key)}
                        disabled={inList}
                        onChange={() => toggle(f.key)}
                      />
                      <span className="find-text">
                        <span className="find-name">{f.name}</span>
                        <span className="find-meta">
                          {f.type} · {f.city}
                          {inList && " · already in your list"}
                        </span>
                        <span className="find-contacts">
                          {f.email && <span>✉ {f.email}</span>}
                          {f.instagram && <span>{f.instagram}</span>}
                          {f.website && <span>{f.website.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "")}</span>}
                          {f.phone && <span>☎ {f.phone}</span>}
                          {!f.email && !f.instagram && !f.website && !f.phone && (
                            <span className="muted">No contact details on the map</span>
                          )}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <p className="find-credit">Venue data © OpenStreetMap contributors</p>

        <div className="sheet-actions find-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          {results && results.length > 0 && (
            <button type="button" className="btn primary" disabled={busy || picked.size === 0} onClick={addPicked}>
              {busy ? "Adding…" : `Add ${picked.size || ""} to list`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
