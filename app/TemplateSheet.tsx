"use client";

import { useEffect, useState } from "react";
import { supabase, fillTemplate, unknownPlaceholders, type Template } from "@/lib/supabase";

const SAMPLE = { name: "Concorde 2", city: "Brighton", type: "Club" as const };

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export default function TemplateSheet({
  userId,
  templates,
  followUpDays,
  onClose,
  onSaved,
}: {
  userId: string;
  templates: Template[];
  followUpDays: number;
  onClose: () => void;
  onSaved: (templates: Template[], followUpDays: number) => void;
}) {
  const [drafts, setDrafts] = useState<Template[]>(templates);
  const [selected, setSelected] = useState(templates[0]?.id ?? "");
  const [days, setDays] = useState(followUpDays);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const current = drafts.find((t) => t.id === selected) ?? null;

  function update(patch: Partial<Template>) {
    setDrafts((ds) => ds.map((t) => (t.id === selected ? { ...t, ...patch } : t)));
  }

  function addTemplate() {
    const t: Template = {
      id: newId(),
      name: "New template",
      subject: "",
      body: "Hi {venue} team,\n\n",
      position: drafts.length,
    };
    setDrafts((ds) => [...ds, t]);
    setSelected(t.id);
  }

  function deleteCurrent() {
    if (!current) return;
    if (!confirm(`Delete the "${current.name}" template?`)) return;
    const rest = drafts.filter((t) => t.id !== current.id);
    setDrafts(rest);
    setSelected(rest[0]?.id ?? "");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setError(null);

    const rows = drafts.map((t, i) => ({
      id: t.id,
      user_id: userId,
      name: t.name.trim() || "Untitled",
      subject: t.subject.trim(),
      body: t.body,
      position: i,
    }));
    const removed = templates.filter((t) => !drafts.some((d) => d.id === t.id)).map((t) => t.id);
    const cleanDays = Math.min(90, Math.max(1, Math.round(days) || 7));

    const results = await Promise.all([
      rows.length ? supabase.from("email_templates").upsert(rows) : Promise.resolve({ error: null }),
      removed.length
        ? supabase.from("email_templates").delete().in("id", removed)
        : Promise.resolve({ error: null }),
      supabase
        .from("settings")
        .upsert({ user_id: userId, follow_up_days: cleanDays, updated_at: new Date().toISOString() }, {
          onConflict: "user_id",
        }),
    ]);
    setSaving(false);
    const failed = results.find((r) => r.error)?.error;
    if (failed) {
      setError(
        /email_templates|settings/.test(failed.message)
          ? "Couldn't save: a table isn't set up in Supabase yet. Run the new SQL from supabase/schema.sql."
          : failed.message
      );
      return;
    }
    onSaved(
      rows.map(({ id, name, subject, body, position }) => ({ id, name, subject, body, position })),
      cleanDays
    );
  }

  return (
    <div className="overlay" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2 className="sheet-title">Email templates</h2>
        <p className="find-place">
          Use <code>{"{club}"}</code> (or <code>{"{venue}"}</code>), <code>{"{city}"}</code> and{" "}
          <code>{"{type}"}</code>: they&apos;re swapped for each venue&apos;s details.
        </p>

        <div className="find-cats" role="tablist">
          {drafts.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === selected}
              className={`chip ${t.id === selected ? "active" : ""}`}
              onClick={() => setSelected(t.id)}
            >
              {t.name || "Untitled"}
            </button>
          ))}
          <button type="button" className="chip" onClick={addTemplate}>
            + New
          </button>
        </div>

        {current ? (
          <>
            <label>
              Template name
              <input value={current.name} onChange={(e) => update({ name: e.target.value })} required />
            </label>
            <label>
              Subject
              <input value={current.subject} onChange={(e) => update({ subject: e.target.value })} required />
            </label>
            <label>
              Message
              <textarea
                value={current.body}
                onChange={(e) => update({ body: e.target.value })}
                rows={12}
                required
              />
            </label>

            {unknownPlaceholders(current.subject + " " + current.body).length > 0 && (
              <p className="warn">
                Not recognised: {unknownPlaceholders(current.subject + " " + current.body).join(", ")}. These
                won&apos;t be filled in. Use {"{club}"}, {"{city}"} or {"{type}"}.
              </p>
            )}

            {current.body
              .split("\n")
              .some((line) => /instagram/i.test(line) && !/https?:\/\/|instagram\.com/i.test(line)) && (
              <p className="warn">
                Tip: write your Instagram as a full address, e.g. https://instagram.com/yourname, so it&apos;s a
                tappable link in the email.
              </p>
            )}

            <div className="template-row">
              <button type="button" className="link-btn preview-toggle" onClick={() => setPreview((p) => !p)}>
                {preview ? "Hide preview" : "Preview for an example venue"}
              </button>
              <button type="button" className="link-btn delete-link" onClick={deleteCurrent}>
                Delete template
              </button>
            </div>
            {preview && (
              <div className="preview">
                <p className="preview-subject">{fillTemplate(current.subject, SAMPLE)}</p>
                <p className="preview-body">{fillTemplate(current.body, SAMPLE)}</p>
              </div>
            )}
          </>
        ) : (
          <p className="muted">No templates. Tap “+ New” to write one.</p>
        )}

        <label>
          After emailing, follow up in (days)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={90}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </label>

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        <div className="sheet-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
