"use client";

import { useEffect, useState } from "react";
import { composeLinks, fillTemplate, suggestedTemplate, type Template, type Venue } from "@/lib/supabase";

type Method = "app" | "gmail" | "outlook" | "copy";
const METHOD_KEY = "gigfinder.sendMethod";

// Phones and tablets open their email app reliably, so they skip the
// "how do you want to send it?" step. Computers often have no email app set up.
function isPhoneOrTablet() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua)) return true;
  // iPads can report themselves as a Mac; spot them by their touch screen.
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

// Step 1: which template. Step 2: how to send it (email app, Gmail, Outlook or copy).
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
  const [chosen, setChosen] = useState<Template | null>(null);
  const [preferred, setPreferred] = useState<Method | null>(null);
  const [copied, setCopied] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    setMobile(isPhoneOrTablet());
    try {
      setPreferred((localStorage.getItem(METHOD_KEY) as Method) || null);
    } catch {}
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const suggested = suggestedTemplate(templates, venue);

  function remember(m: Method) {
    try {
      localStorage.setItem(METHOD_KEY, m);
    } catch {}
  }

  // Let the browser follow the link before this box closes.
  function sent(m: Method) {
    remember(m);
    setTimeout(onPicked, 400);
  }

  async function copy(links: ReturnType<typeof composeLinks>) {
    const text = `To: ${venue.email}\nSubject: ${links.subject}\n\n${links.body}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    remember("copy");
    setCopied(true);
  }

  const links = chosen ? composeLinks(venue, chosen) : null;
  const methods: { key: Method; label: string; hint: string }[] = [
    { key: "app", label: "Email app", hint: "Mail, Gmail or Outlook app on this device" },
    { key: "gmail", label: "Gmail", hint: "Opens a new email in Gmail in your browser" },
    { key: "outlook", label: "Outlook", hint: "Opens a new email in Outlook on the web" },
    { key: "copy", label: "Copy text", hint: "Copy the email and paste it anywhere" },
  ];
  const ordered = preferred
    ? [...methods.filter((m) => m.key === preferred), ...methods.filter((m) => m.key !== preferred)]
    : methods;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2 className="sheet-title">Email {venue.name}</h2>

        {!chosen || !links ? (
          <>
            <p className="find-place">
              Which email do you want to send?{mobile && " It opens in your email app, ready to check."}
            </p>
            <div className="pick-list">
              {templates.map((t) => {
                const cls = `pick-item ${suggested?.id === t.id ? "suggested" : ""}`;
                const inner = (
                  <>
                    <span className="pick-name">
                      {t.name}
                      {suggested?.id === t.id && <span className="pick-badge">Suggested</span>}
                    </span>
                    <span className="pick-subject">{fillTemplate(t.subject, venue)}</span>
                  </>
                );
                // Phone: open the email app straight away.
                return mobile ? (
                  <a key={t.id} className={cls} href={composeLinks(venue, t).mailto} onClick={() => sent("app")}>
                    {inner}
                  </a>
                ) : (
                  <button key={t.id} type="button" className={cls} onClick={() => setChosen(t)}>
                    {inner}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <p className="find-place">
              <strong>{chosen.name}</strong> to {venue.email}. How do you want to send it?
            </p>
            <div className="pick-list">
              {ordered.map((m) => {
                const cls = `pick-item ${preferred === m.key ? "suggested" : ""}`;
                const inner = (
                  <>
                    <span className="pick-name">
                      {m.key === "copy" && copied ? "Copied ✓" : m.label}
                      {preferred === m.key && <span className="pick-badge">Last used</span>}
                    </span>
                    <span className="pick-subject">
                      {m.key === "copy" && copied ? "Paste it into a new email, then come back." : m.hint}
                    </span>
                  </>
                );
                if (m.key === "copy")
                  return (
                    <button key={m.key} type="button" className={cls} onClick={() => copy(links)}>
                      {inner}
                    </button>
                  );
                const href = m.key === "app" ? links.mailto : m.key === "gmail" ? links.gmail : links.outlook;
                return (
                  <a
                    key={m.key}
                    className={cls}
                    href={href}
                    target={m.key === "app" ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    onClick={() => sent(m.key)}
                  >
                    {inner}
                  </a>
                );
              })}
            </div>
          </>
        )}

        <div className="sheet-actions">
          {chosen && templates.length > 1 ? (
            <button type="button" className="link-btn preview-toggle" onClick={() => { setChosen(null); setCopied(false); }}>
              ← Other template
            </button>
          ) : (
            <button type="button" className="link-btn preview-toggle" onClick={onEditTemplates}>
              Edit templates
            </button>
          )}
          <span className="spacer" />
          {copied ? (
            <button type="button" className="btn primary" onClick={onPicked}>
              Done
            </button>
          ) : (
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
