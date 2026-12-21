import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { formatDateTime, formatRelativeTime } from "../utils/format.js";

const ICON_MAP = {
  created: AlertCircle,
  deduplicated: Layers,
  status_changed: CheckCircle2,
  severity_changed: ShieldAlert,
  assignee_changed: UserCheck,
  comment: MessageSquare,
  resolved: CheckCircle2,
  reopened: RotateCcw,
};

export function Timeline({
  entries = [],
  operatorName = "Operator",
  onAddComment,
  submitting,
}) {
  const [actor, setActor] = useState(operatorName);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setActor(operatorName);
  }, [operatorName]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!message.trim()) return;
    const ok = await onAddComment({
      actor: actor.trim() || "Operator",
      message: message.trim(),
    });
    if (ok) {
      setMessage("");
    }
  }

  // Show newest activity at the bottom or top? Chronological newest-first is crisp for debugging
  const ordered = [...entries].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <div className="card card-pad">
      <div className="card-header">
        <div>
          <h3 className="card-title">Audit Timeline &amp; Investigation Notes</h3>
          <div className="card-subtitle">
            {entries.length} event{entries.length === 1 ? "" : "s"} recorded
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          marginBottom: 20,
          paddingBottom: 18,
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div className="form-grid" style={{ gridTemplateColumns: "180px 1fr" }}>
          <input
            className="input"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
            placeholder="Your name"
            aria-label="Note author"
          />
          <input
            className="input"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Add an investigation update, root-cause clue, or handoff note..."
            aria-label="Investigation note"
          />
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={submitting || !message.trim()}
          >
            {submitting ? "Posting..." : "Add Note"}
          </button>
        </div>
      </form>

      <ul className="timeline-list">
        {ordered.map((entry) => {
          const Icon = ICON_MAP[entry.type] || AlertCircle;
          return (
            <li key={entry._id || `${entry.type}-${entry.createdAt}`} className="timeline-item">
              <div className={`timeline-icon type-${entry.type}`}>
                <Icon size={14} />
              </div>
              <div className="timeline-body">
                <div className="timeline-msg">{entry.message}</div>
                <div className="timeline-meta">
                  <strong>{entry.actor || "System"}</strong> &middot;{" "}
                  <span title={formatDateTime(entry.createdAt)}>
                    {formatRelativeTime(entry.createdAt)}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
