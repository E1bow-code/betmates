import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import * as dataStore from "../lib/dataStore.js";
import { useAuth } from "../context/AuthContext.jsx";

// "Suggest a change" - a note straight to whoever runs Slipmates. Lives on the Account page, where people already go
// when something's bugging them. Plain text only on purpose: no upload bucket or moderation to maintain, and a
// sentence about what felt wrong is usually enough to find it. Nothing here goes live on its own - the operator
// reads the inbox (AdminSuggestionsPage) and decides.
export default function SuggestionBox() {
  const location = useLocation();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [status, setStatus] = useState(null); // null | 'sending' | 'sent' | {error}
  const sending = status === "sending";

  async function handleSend(e) {
    e.preventDefault();
    if (sending || text.trim().length < 3) return;
    setStatus("sending");
    try {
      await dataStore.submitSuggestion({
        message: text,
        page: location.pathname,
      });
      setText("");
      setStatus("sent");
    } catch (err) {
      setStatus({ error: err.message || "Could not send that - try again." });
    }
  }

  return (
    <div className="account-section">
      <h2 className="market-title">Suggest a change</h2>
      <p className="hint">
        Something confusing, broken or missing? Tell us - every note is read.
      </p>
      <form onSubmit={handleSend}>
        <label className="field" style={{ marginBottom: 8 }}>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (status !== "sending") setStatus(null);
            }}
            rows={4}
            maxLength={2000}
            placeholder="What would you change?"
            aria-label="Your suggestion"
            disabled={sending}
          />
        </label>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={sending || text.trim().length < 3}
        >
          {sending ? "Sending…" : "Send suggestion"}
        </button>
      </form>
      {status === "sent" && (
        <div className="hint" role="status">
          Thanks - sent. We read every one.
        </div>
      )}
      {user?.isAdmin && (
        <p className="hint">
          <Link to="/admin/suggestions">Open the suggestions inbox</Link>
        </p>
      )}
      {status && status.error && <div className="error">{status.error}</div>}
    </div>
  );
}
