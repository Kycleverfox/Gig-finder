"use client";

import { useEffect } from "react";
import { mailtoFor, suggestedTemplate, type Template, type Venue } from "@/lib/supabase";

// "Which email?" — each option opens the email app with that template filled in.
export default function PickTemplate({
  venue,
  templates,
  onPicked,
  onEditTemplates,
  onClose,
}: {
  venue: Venue;
  templates: Template[];
  onPicked: () => void;
  onEditTemplates: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const suggested = suggestedTemplate(templates, venue);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2 className="sheet-title">Email {venue.name}</h2>
        <p className="find-place">Choose which email to send. It opens in your email app, ready to check.</p>
        <div className="pick-list">
          {templates.map((t) => (
            <a
              key={t.id}
              className={`pick-item ${suggested?.id === t.id ? "suggested" : ""}`}
              href={mailtoFor(venue, t)}
              onClick={onPicked}
            >
              <span className="pick-name">
                {t.name}
                {suggested?.id === t.id && <span className="pick-badge">Suggested</span>}
              </span>
              <span className="pick-subject">{t.subject.replace(/\{venue\}/gi, venue.name)}</span>
            </a>
          ))}
        </div>
        <div className="sheet-actions">
          <button type="button" className="link-btn preview-toggle" onClick={onEditTemplates}>
            Edit templates
          </button>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
