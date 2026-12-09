"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Login from "./Login";
import FindSheet from "./FindSheet";
import {
  supabase,
  isConfigured,
  configProblem,
  STATUSES,
  TYPES,
  STARTER_TEMPLATES,
  type Template,
  type Status,
  type Venue,
  type VenueType,
} from "@/lib/supabase";
import TemplateSheet from "./TemplateSheet";
import PickTemplate from "./PickTemplate";

type Draft = {
  name: string;
  city: string;
  type: VenueType;
  link: string;
  email: string;
  status: Status;
  notes: string;
  follow_up_date: string;
};

const emptyDraft: Draft = {
  name: "",
  city: "",
  type: "Club",
  link: "",
  email: "",
  status: "To contact",
  notes: "",
  follow_up_date: "",
};

// Today's date as YYYY-MM-DD in the phone's own time zone.
function todayString() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// Turn "@handle", "instagram.com/x" or "site.com" into a clickable URL.
function toUrl(link: string) {
  const v = link.trim();
  if (!v) return "";
  if (v.startsWith("@")) return `https://instagram.com/${v.slice(1)}`;
  if (/^https?:\/\//i.test(v)) return v;
  // A bare name with no dot (e.g. "kymossman1") is an Instagram handle.
  if (/^[a-z0-9_.]+$/i.test(v) && !v.includes(".")) return `https://instagram.com/${v}`;
  return `https://${v}`;
}

function linkLabel(link: string) {
  const v = link.trim();
  if (v.startsWith("@")) return v;
  if (/^[a-z0-9_]+$/i.test(v)) return `@${v}`;
  return v.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

function addDays(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

function formatDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Status | "All">("All");
  const [editing, setEditing] = useState<Venue | "new" | null>(null);
  const [finding, setFinding] = useState(false);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [followUpDays, setFollowUpDays] = useState(7);
  // Venue whose "which email?" picker is open.
  const [picking, setPicking] = useState<Venue | null>(null);
  const [editingTemplate, setEditingTemplate] = useState(false);
  // Venue waiting to be emailed once a template exists.
  const [pendingEmail, setPendingEmail] = useState<Venue | null>(null);
  // Venue just emailed: offer to mark it as contacted.
  const [emailed, setEmailed] = useState<Venue | null>(null);

  // Find out if someone is logged in, and keep track when they log in or out.
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;

  useEffect(() => {
    if (!supabase || !userId) {
      setVenues([]);
      setLoading(true);
      return;
    }
    supabase
      .from("venues")
      .select("*")
      .order("name")
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setVenues((data as Venue[]) ?? []);
        setLoading(false);
      });
    loadTemplates(userId);
  }, [userId]);

  const loadingTemplates = useRef(false);

  async function loadTemplates(uid: string) {
    if (!supabase || loadingTemplates.current) return;
    loadingTemplates.current = true;
    try {
      await loadTemplatesInner(uid);
    } finally {
      loadingTemplates.current = false;
    }
  }

  async function loadTemplatesInner(uid: string) {
    if (!supabase) return;
    const [settingsRes, templatesRes] = await Promise.all([
      supabase.from("settings").select("email_subject, email_body, follow_up_days").maybeSingle(),
      supabase.from("email_templates").select("id, name, subject, body, position").order("position"),
    ]);
    const settings = settingsRes.data as
      | { email_subject: string; email_body: string; follow_up_days: number }
      | null;
    if (settings?.follow_up_days) setFollowUpDays(settings.follow_up_days);
    if (templatesRes.error) return; // Table not set up yet; the editor explains.

    let list = (templatesRes.data as Template[]) ?? [];
    if (list.length === 0) {
      // First time: create the three starter templates. If an older single
      // template was saved, each one starts as a copy of it.
      const old = settings?.email_body?.trim() ? settings : null;
      const rows = STARTER_TEMPLATES.map((t, i) => ({
        user_id: uid,
        name: t.name,
        subject: old ? old.email_subject : t.subject,
        body: old ? old.email_body : t.body,
        position: i,
      }));
      const { data } = await supabase
        .from("email_templates")
        .insert(rows)
        .select("id, name, subject, body, position");
      list = ((data as Template[]) ?? []).sort((a, b) => a.position - b.position);
    }
    setTemplates(list);
  }

  function onEmailClick(venue: Venue) {
    if (templates.length === 0) {
      // No templates yet: write one first, then choose.
      setPendingEmail(venue);
      setEditingTemplate(true);
    } else {
      setPicking(venue);
    }
  }

  async function markContacted(venue: Venue) {
    if (!supabase) return;
    const days = followUpDays;
    const update = {
      status: venue.status === "To contact" ? ("Contacted" as Status) : venue.status,
      follow_up_date: addDays(days),
    };
    setEmailed(null);
    const { error } = await supabase.from("venues").update(update).eq("id", venue.id);
    if (error) return setError(error.message);
    setVenues((vs) => vs.map((v) => (v.id === venue.id ? { ...v, ...update } : v)));
  }

  const today = todayString();

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: venues.length };
    for (const s of STATUSES) c[s] = venues.filter((v) => v.status === s).length;
    return c;
  }, [venues]);

  const { due, rest } = useMemo(() => {
    const shown = venues.filter((v) => filter === "All" || v.status === filter);
    const due = shown
      .filter((v) => v.follow_up_date && v.follow_up_date <= today)
      .sort((a, b) => a.follow_up_date!.localeCompare(b.follow_up_date!));
    const rest = shown
      .filter((v) => !(v.follow_up_date && v.follow_up_date <= today))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { due, rest };
  }, [venues, filter, today]);

  async function changeStatus(venue: Venue, status: Status) {
    if (!supabase || venue.status === status) return;
    const previous = venue.status;
    setVenues((vs) => vs.map((v) => (v.id === venue.id ? { ...v, status } : v)));
    const { error } = await supabase.from("venues").update({ status }).eq("id", venue.id);
    if (error) {
      setError(error.message);
      setVenues((vs) => vs.map((v) => (v.id === venue.id ? { ...v, status: previous } : v)));
    }
  }

  async function save(draft: Draft) {
    if (!supabase) return false;
    const row = {
      name: draft.name.trim(),
      city: draft.city.trim(),
      type: draft.type,
      link: draft.link.trim(),
      email: draft.email.trim(),
      status: draft.status,
      notes: draft.notes,
      follow_up_date: draft.follow_up_date || null,
    };
    if (editing === "new") {
      const { data, error } = await supabase.from("venues").insert(row).select().single();
      if (error) return setError(error.message), false;
      setVenues((vs) => [...vs, data as Venue]);
    } else if (editing) {
      const { data, error } = await supabase
        .from("venues")
        .update(row)
        .eq("id", editing.id)
        .select()
        .single();
      if (error) return setError(error.message), false;
      setVenues((vs) => vs.map((v) => (v.id === editing.id ? (data as Venue) : v)));
    }
    setError(null);
    setEditing(null);
    return true;
  }

  async function remove(venue: Venue) {
    if (!supabase) return;
    if (!confirm(`Delete "${venue.name}"? This can't be undone.`)) return;
    const { error } = await supabase.from("venues").delete().eq("id", venue.id);
    if (error) return setError(error.message);
    setVenues((vs) => vs.filter((v) => v.id !== venue.id));
    setEditing(null);
  }

  if (!isConfigured) {
    return (
      <main className="wrap">
        <h1 className="title">Gig Finder</h1>
        <div className="notice">
          <p>
            <strong>Supabase isn&apos;t connected yet.</strong>
          </p>
          <p>{configProblem}</p>
          <p>
            Fix it in your host&apos;s environment settings (or <code>.env.local</code>), then
            redeploy or restart the app.
          </p>
        </div>
      </main>
    );
  }

  if (!authChecked) {
    return (
      <main className="wrap">
        <p className="muted center">Loading…</p>
      </main>
    );
  }

  if (!session) return <Login />;

  return (
    <main className="wrap">
      <header className="header">
        <h1 className="title">Gig Finder</h1>
        <div className="header-actions">
          <button className="btn" onClick={() => setFinding(true)}>
            Find
          </button>
          <button className="btn primary" onClick={() => setEditing("new")}>
            + Add
          </button>
        </div>
      </header>

      <nav className="filters" aria-label="Filter by status">
        {(["All", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            className={`chip ${filter === s ? "active" : ""}`}
            onClick={() => setFilter(s)}
            aria-pressed={filter === s}
          >
            {s} <span className="count">{counts[s] ?? 0}</span>
          </button>
        ))}
      </nav>

      {error && (
        <div className="error" role="alert">
          {error}
          <button className="link-btn" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}

      {loading ? (
        <p className="muted center">Loading…</p>
      ) : venues.length === 0 ? (
        <div className="empty">
          <p>No venues yet.</p>
          <div className="empty-actions">
            <button className="btn" onClick={() => setFinding(true)}>
              Find venues near you
            </button>
            <button className="btn primary" onClick={() => setEditing("new")}>
              Add one yourself
            </button>
          </div>
        </div>
      ) : (
        <>
          {due.length > 0 && (
            <section>
              <h2 className="section-title due-title">Follow up now ({due.length})</h2>
              {due.map((v) => (
                <Card
                  key={v.id}
                  venue={v}
                  today={today}
                  onEmail={onEmailClick}
                  onStatus={changeStatus}
                  onEdit={setEditing}
                />
              ))}
            </section>
          )}
          <section>
            {due.length > 0 && rest.length > 0 && <h2 className="section-title">Everything else</h2>}
            {rest.map((v) => (
              <Card
                  key={v.id}
                  venue={v}
                  today={today}
                  onEmail={onEmailClick}
                  onStatus={changeStatus}
                  onEdit={setEditing}
                />
            ))}
            {due.length === 0 && rest.length === 0 && (
              <p className="muted center">Nothing with status “{filter}”.</p>
            )}
          </section>
        </>
      )}

      <footer className="footer">
        <button className="btn ghost" onClick={() => setEditingTemplate(true)}>
          Email templates
        </button>
        <button className="btn ghost" onClick={() => supabase?.auth.signOut()}>
          Log out
        </button>
      </footer>

      {editingTemplate && userId && (
        <TemplateSheet
          userId={userId}
          templates={templates}
          followUpDays={followUpDays}
          onClose={() => {
            setEditingTemplate(false);
            setPendingEmail(null);
          }}
          onSaved={(list, days) => {
            setTemplates(list);
            setFollowUpDays(days);
            setEditingTemplate(false);
            if (pendingEmail && list.length > 0) setPicking(pendingEmail);
            setPendingEmail(null);
          }}
        />
      )}

      {picking && (
        <PickTemplate
          venue={picking}
          templates={templates}
          onPicked={() => {
            setEmailed(picking);
            setPicking(null);
          }}
          onEditTemplates={() => {
            setPendingEmail(picking);
            setPicking(null);
            setEditingTemplate(true);
          }}
          onClose={() => setPicking(null)}
        />
      )}

      {emailed && (
        <div className="toast" role="status">
          <p>
            Sent your email to <strong>{emailed.name}</strong>?
          </p>
          <div className="toast-actions">
            <button className="btn" onClick={() => setEmailed(null)}>
              Not yet
            </button>
            <button className="btn primary" onClick={() => markContacted(emailed)}>
              {emailed.status === "To contact" ? "Mark contacted" : "Set follow-up"} · {followUpDays}{" "}
              days
            </button>
          </div>
        </div>
      )}

      {finding && (
        <FindSheet
          existing={venues}
          onClose={() => setFinding(false)}
          onAdded={(added) => {
            setVenues((vs) => [...vs, ...added]);
            setFinding(false);
          }}
        />
      )}

      {editing && (
        <EditSheet
          venue={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={save}
          onDelete={remove}
        />
      )}
    </main>
  );
}

function Card({
  venue,
  today,
  onEmail,
  onStatus,
  onEdit,
}: {
  venue: Venue;
  today: string;
  onEmail: (v: Venue) => void;
  onStatus: (v: Venue, s: Status) => void;
  onEdit: (v: Venue) => void;
}) {

  const overdue = venue.follow_up_date && venue.follow_up_date < today;
  const dueToday = venue.follow_up_date === today;
  const url = toUrl(venue.link);

  return (
    <article className={`card ${overdue || dueToday ? "card-due" : ""}`}>
      <div className="card-top">
        <div className="card-main">
          <h3 className="name">{venue.name}</h3>
          <p className="meta">
            <span className="type">{venue.type}</span>
            {venue.city && <span> · {venue.city}</span>}
          </p>
          {url && (
            <a className="link" href={url} target="_blank" rel="noopener noreferrer">
              {linkLabel(venue.link)} ↗
            </a>
          )}
          {venue.email && (
            <button type="button" className="link link-as-btn" onClick={() => onEmail(venue)}>
              ✉ {venue.email}
            </button>
          )}
        </div>
        <div className="card-buttons">
          <button className="btn small" onClick={() => onEdit(venue)}>
            Edit
          </button>
          {venue.email && (
            <button type="button" className="btn small email-btn" onClick={() => onEmail(venue)}>
              Email
            </button>
          )}
        </div>
      </div>

      <div className="status-row" role="group" aria-label="Status">
        {STATUSES.map((s) => (
          <button
            key={s}
            className={`status ${venue.status === s ? `on s-${s.replace(" ", "-").toLowerCase()}` : ""}`}
            onClick={() => onStatus(venue, s)}
            aria-pressed={venue.status === s}
          >
            {s}
          </button>
        ))}
      </div>

      {(venue.follow_up_date || venue.notes) && (
        <div className="extra">
          {venue.follow_up_date && (
            <p className={`follow ${overdue ? "overdue" : dueToday ? "today" : ""}`}>
              Follow up: {dueToday ? "Today" : formatDate(venue.follow_up_date)}
              {overdue && " (overdue)"}
            </p>
          )}
          {venue.notes && <p className="notes">{venue.notes}</p>}
        </div>
      )}
    </article>
  );
}

function EditSheet({
  venue,
  onCancel,
  onSave,
  onDelete,
}: {
  venue: Venue | null;
  onCancel: () => void;
  onSave: (d: Draft) => Promise<boolean>;
  onDelete: (v: Venue) => void;
}) {
  const [draft, setDraft] = useState<Draft>(
    venue
      ? {
          name: venue.name,
          city: venue.city,
          type: venue.type,
          link: venue.link,
          email: venue.email ?? "",
          status: venue.status,
          notes: venue.notes,
          follow_up_date: venue.follow_up_date ?? "",
        }
      : emptyDraft
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim()) return;
    setSaving(true);
    const ok = await onSave(draft);
    if (!ok) setSaving(false);
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2 className="sheet-title">{venue ? "Edit venue" : "Add venue"}</h2>

        <label>
          Name
          <input
            value={draft.name}
            onChange={(e) => set("name", e.target.value)}
            required
            autoFocus={!venue}
            placeholder="e.g. Fabric"
          />
        </label>

        <div className="two">
          <label>
            City
            <input value={draft.city} onChange={(e) => set("city", e.target.value)} placeholder="e.g. London" />
          </label>
          <label>
            Type
            <select value={draft.type} onChange={(e) => set("type", e.target.value as VenueType)}>
              {TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>

        <label>
          Website or Instagram
          <input
            value={draft.link}
            onChange={(e) => set("link", e.target.value)}
            placeholder="https://… or @handle"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
          />
        </label>

        <label>
          Email
          <input
            type="email"
            value={draft.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="bookings@venue.com"
            inputMode="email"
            autoCapitalize="off"
            autoCorrect="off"
          />
        </label>

        <div className="two">
          <label>
            Status
            <select value={draft.status} onChange={(e) => set("status", e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Follow-up date
            <input
              type="date"
              value={draft.follow_up_date}
              onChange={(e) => set("follow_up_date", e.target.value)}
            />
          </label>
        </div>

        <label>
          Notes
          <textarea
            value={draft.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={4}
            placeholder="Who to talk to, what they said, mixes sent…"
          />
        </label>

        <div className="sheet-actions">
          {venue && (
            <button type="button" className="btn danger" onClick={() => onDelete(venue)}>
              Delete
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={saving || !draft.name.trim()}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
