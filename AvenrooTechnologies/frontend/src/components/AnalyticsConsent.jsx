import { useEffect, useState } from "react";
import { Analytics } from "@vercel/analytics/react";
import { Link, useLocation } from "react-router-dom";
import { PRIVACY_CHOICES_EVENT } from "../utils/privacyChoices";

const CONSENT_KEY = "avenroo-analytics-choice-v1";

function excludeVerificationEvents(event) {
  return /\/verify-certificate(?:[/?#]|$)/i.test(event.url) ? null : event;
}

export default function AnalyticsConsent() {
  const location = useLocation();
  const [choice, setChoice] = useState(() => {
    try {
      const savedChoice = window.localStorage.getItem(CONSENT_KEY);
      return savedChoice === "accepted" || savedChoice === "rejected" ? savedChoice : "unknown";
    } catch {
      return "unknown";
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const openSettings = () => setSettingsOpen(true);
    window.addEventListener(PRIVACY_CHOICES_EVENT, openSettings);
    return () => window.removeEventListener(PRIVACY_CHOICES_EVENT, openSettings);
  }, []);

  const saveChoice = (nextChoice) => {
    try {
      window.localStorage.setItem(CONSENT_KEY, nextChoice);
    } catch {
      // Keep the choice for this page view if browser storage is unavailable.
    }
    setChoice(nextChoice);
    setSettingsOpen(false);
  };

  return (
    <>
      {choice === "accepted" && location.pathname !== "/admin" && <Analytics beforeSend={excludeVerificationEvents} />}
      {(choice === "unknown" || settingsOpen) && (
        <aside
          role="region"
          aria-label="Optional analytics privacy choices"
          className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-3xl rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-4 text-[var(--text-strong)] shadow-2xl backdrop-blur-xl sm:inset-x-6 sm:bottom-6 sm:p-5"
        >
          <p className="text-sm leading-6 text-[var(--text-body)]">
            Optional page analytics are off unless you allow them. If enabled, Vercel Analytics
            receives page, referrer, device, browser, and approximate location details. Read the{" "}
            <Link to="/privacy" className="font-semibold underline underline-offset-2">
              Privacy Notice
            </Link>
            . You can change this choice at any time in the footer.
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => saveChoice("rejected")}
              className="secondary-button min-h-11 rounded-full px-4 py-2 text-sm font-semibold"
            >
              Keep analytics off
            </button>
            <button
              type="button"
              onClick={() => saveChoice("accepted")}
              className="brand-button min-h-11 rounded-full px-4 py-2 text-sm font-semibold"
            >
              Allow analytics
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
