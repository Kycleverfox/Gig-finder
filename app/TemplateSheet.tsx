"use client";

import { useEffect, useState } from "react";
import { supabase, fillTemplate, DEFAULT_TEMPLATE, type EmailTemplate } from "@/lib/supabase";

export default function TemplateSheet({
  userId,
  template,
  onClose,
  onSaved,
}: {
  userId: string;
  template: EmailTemplate | null;
  onClose: () => void;
  onSaved: (t: EmailTemplate) => void;
}) {
  const [draft, setDraft] = useState<EmailTemplate>(template ?? DEFAULT_TEMPLATE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setError(null);
    const row = {
      user_id: userId,
      email_subject: draft.email_subject.trim(),
      email_body: draft.email_body,
      follow_up_days: Math.min(90, Math.max(1, Math.round(draft.follow_up_days) || 7)),
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("settings").upsert(row, { onConflict: "user_id" });
    setSaving(false);
    if (error) {
      setError(
        error.message.includes("settings")
          ? "Couldn't save: the settings table isn't set up in Supabase yet. Run the new SQL from supabase/schema.sql."
          : error.message
      );
      return;
    }
    onSaved(row);
  }

  const sample = { name: "Concorde 2", city: "Brighton", type: "Club" as const };

  return (
    <div className="overlay" onClick={onClose}>
      <form className="sheet" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h2 className="sheet-title">Email template</h2>
        <p className="find-place">
          Use <code>{"{venue}"}</code>, <code>{"{city}"}</code> and <code>{"{type}"}</code>: they&apos;re
          swapped for each venue&apos;s details. Tap a venue&apos;s <strong>Email</strong> button to open
          this in your email app, ready to check and send.
        </p>

        <label>
          Subject
          <input
            value={draft.email_subject}
            onChange={(e) => setDraft({ ...draft, email_subject: e.target.value })}
            required
          />
        </label>

        <label>
          Message
          <textarea
            value={draft.email_body}
            onChange={(e) => setDraft({ ...draft, email_body: e.target.value })}
            rows={12}
            required
          />
        </label>

        <label>
          After emailing, follow up in (days)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={90}
            value={draft.follow_up_days}
            onChange={(e) => setDraft({ ...draft, follow_up_days: Number(e.target.value) })}
          />
        </label>

        <button type="button" className="link-btn preview-toggle" onClick={() => setPreview((p) => !p)}>
          {preview ? "Hide preview" : "Preview for an example venue"}
        </button>
        {preview && (
          <div className="preview">
            <p className="preview-subject">{fillTemplate(draft.email_subject, sample)}</p>
            <p className="preview-body">{fillTemplate(draft.email_body, sample)}</p>
          </div>
        )}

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
            {saving ? "Saving…" : "Save template"}
          </button>
        </div>
      </form>
    </div>
  );
}
