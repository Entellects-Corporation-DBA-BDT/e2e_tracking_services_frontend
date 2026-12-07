import { useCallback, useEffect, useRef, useState } from "react";
import {
  FaArrowRight,
  FaBell,
  FaCheck,
  FaCheckDouble,
  FaClipboardCheck,
  FaComments,
  FaFilter,
  FaInbox,
  FaSearch,
  FaSyncAlt,
  FaTasks,
  FaTimes,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import {
  getNotificationCenter,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../api/chatApi";
import {
  chatDate,
  chatDateKey,
  chatDateLabel,
  chatFullDate,
  chatIsoDate,
  chatTimeLabel,
} from "../Chat/chatDates";
import { safeDashboardDestination } from "../../auth/session";
import "../../styles/Dashboard/notifications.css";
const category = (item) =>
  /timesheet|review|approv|reject/.test(item.type || "")
    ? "reviews"
    : /assign|task/.test(item.type || "")
      ? "assignments"
      : /message|chat|discussion/.test(item.type || "")
        ? "messages"
        : "updates";
const categories = [
  ["all", "All activity", FaInbox],
  ["messages", "Messages & discussions", FaComments],
  ["reviews", "Reviews & approvals", FaClipboardCheck],
  ["assignments", "Assignments", FaTasks],
  ["updates", "Other updates", FaBell],
];
const message = (e) =>
  e?.response?.data?.message || "Notifications could not be updated. Please try again.";
export default function NotificationsPage() {
  const navigate = useNavigate(),
    [data, setData] = useState({ items: [], unread: 0 }),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [kind, setKind] = useState("all"),
    [announcement, setAnnouncement] = useState(""),
    [, setDay] = useState(chatDateKey(new Date()));
  const mounted = useRef(false),
    requestVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      const result = await getNotificationCenter();
      if (mounted.current && version === requestVersion.current) {
        setData({ items: result.items || [], unread: Number(result.unread) || 0 });
        setError("");
      }
    } catch (e) {
      if (mounted.current && version === requestVersion.current) setError(message(e));
    } finally {
      if (mounted.current && version === requestVersion.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    load();
    const refresh = () => {
      if (document.visibilityState === "visible") {
        setDay(chatDateKey(new Date()));
        load();
      }
    };
    const timer = setInterval(refresh, 15000);
    window.addEventListener("e2e-notifications-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      mounted.current = false;
      requestVersion.current++;
      clearInterval(timer);
      window.removeEventListener("e2e-notifications-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [load]);
  const mark = async (item) => {
    if (busy) return false;
    setBusy(true);
    setError("");
    requestVersion.current++;
    try {
      await markNotificationRead(item.id);
      if (!mounted.current) return false;
      setData((current) => ({
        ...current,
        items: current.items.map((row) => (row.id === item.id ? { ...row, is_read: 1 } : row)),
        unread: Math.max(0, current.unread - 1),
      }));
      setAnnouncement("Notification marked as read.");
      window.dispatchEvent(new Event("e2e-notifications-changed"));
      return true;
    } catch (e) {
      if (mounted.current) setError(message(e));
      return false;
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const open = async (item) => {
    if (busy) return;
    if (!Number(item.is_read) && !(await mark(item))) return;
    const conversation = Number(item.conversation_id);
    navigate(
      safeDashboardDestination(
        item.destination_url,
        conversation > 0 ? `/dashboard/chat?conversation=${conversation}` : "/dashboard/my-profile"
      )
    );
  };
  const markAll = async () => {
    setBusy(true);
    setError("");
    requestVersion.current++;
    try {
      await markAllNotificationsRead();
      if (!mounted.current) return;
      setData((current) => ({
        unread: 0,
        items: current.items.map((item) => ({ ...item, is_read: 1 })),
      }));
      setAnnouncement("All notifications marked as read.");
      window.dispatchEvent(new Event("e2e-notifications-changed"));
    } catch (e) {
      if (mounted.current) setError(message(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const items = [...data.items].sort(
      (a, b) => (chatDate(b.created_at)?.getTime() || 0) - (chatDate(a.created_at)?.getTime() || 0)
    ),
    today = items.filter((item) => chatDateLabel(item.created_at) === "Today").length;
  const visible = items.filter(
    (item) =>
      (filter === "all" ||
        (filter === "unread" ? !Number(item.is_read) : Boolean(Number(item.is_read)))) &&
      (kind === "all" || category(item) === kind) &&
      `${item.title || ""} ${item.body || ""}`.toLowerCase().includes(query.trim().toLowerCase())
  );
  const groups = new Map();
  visible.forEach((item) => {
    const key = chatDateKey(item.created_at);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  });
  const reset = () => {
    setFilter("all");
    setKind("all");
    setQuery("");
  };
  return (
    <main className="notifications-workspace">
      <header className="notifications-hero">
        <div>
          <span className="notifications-eyebrow">YOUR ACTIVITY CENTER</span>
          <h1>
            <FaBell />
            Notifications
          </h1>
          <p>Stay connected to your work, your team and what needs your attention.</p>
        </div>
        <div className="notifications-hero-actions">
          <button
            type="button"
            className="notifications-secondary"
            disabled={busy || loading}
            onClick={() => {
              setLoading(true);
              load();
            }}
          >
            <FaSyncAlt />
            Refresh
          </button>
          <button type="button" disabled={busy || !data.unread} onClick={markAll}>
            <FaCheckDouble />
            {busy ? "Updating…" : "Mark all as read"}
          </button>
        </div>
      </header>
      <section className="notifications-stats" aria-label="Activity summary">
        {[
          [FaBell, "Unread", data.unread, "Waiting for your attention"],
          [FaComments, "Today", today, "Updates received today"],
          [FaInbox, "Recent activity", items.length, "Notifications available here"],
        ].map(([Icon, label, value, hint]) => (
          <article key={label}>
            <span>
              <Icon />
            </span>
            <div>
              <small>{label}</small>
              <strong>{value}</strong>
              <p>{hint}</p>
            </div>
          </article>
        ))}
      </section>
      {error && (
        <div className="notifications-error" role="alert">
          {error}
          <button type="button" onClick={load}>
            Try again
          </button>
        </div>
      )}
      {announcement && (
        <p className="notifications-announcement" role="status">
          {announcement}
        </p>
      )}
      <div className="notifications-layout">
        <aside className="notifications-filters">
          <h2>
            <FaFilter />
            Your inbox
          </h2>
          <nav aria-label="Notification read status">
            {[
              ["all", "All notifications"],
              ["unread", "Unread"],
              ["read", "Read"],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                <span>{label}</span>
                <b>
                  {value === "all"
                    ? items.length
                    : items.filter((item) =>
                        value === "unread" ? !Number(item.is_read) : Boolean(Number(item.is_read))
                      ).length}
                </b>
              </button>
            ))}
          </nav>
          <h3>ACTIVITY TYPE</h3>
          <nav aria-label="Notification activity type">
            {categories.map(([value, label, Icon]) => (
              <button
                type="button"
                key={value}
                aria-pressed={kind === value}
                onClick={() => setKind(value)}
              >
                <Icon />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <p>
            Open an update to jump to the related work. Your notifications are visible only to you.
          </p>
        </aside>
        <section className="notifications-feed" aria-label="Notification activity">
          <header>
            <div>
              <h2>
                {filter === "unread"
                  ? "Unread notifications"
                  : filter === "read"
                    ? "Read notifications"
                    : "All notifications"}
              </h2>
              <p>
                {visible.length} {visible.length === 1 ? "update" : "updates"}
                {query ? " matching your search" : ""}
              </p>
            </div>
            <label className="notifications-search">
              <FaSearch />
              <input
                type="search"
                aria-label="Search notifications"
                placeholder="Search your updates"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear notification search"
                  onClick={() => setQuery("")}
                >
                  <FaTimes />
                </button>
              )}
            </label>
          </header>
          {loading && !items.length ? (
            <div className="notifications-empty" role="status">
              <FaSyncAlt />
              <h3>Loading your activity…</h3>
            </div>
          ) : visible.length ? (
            [...groups].map(([key, rows]) => (
              <section className="notifications-day" key={key}>
                <h3>{chatDateLabel(rows[0].created_at)}</h3>
                {rows.map((item) => {
                  const type = category(item),
                    Icon = categories.find(([value]) => value === type)?.[2] || FaBell,
                    unread = !Number(item.is_read);
                  return (
                    <article
                      key={item.id}
                      className={`notification-card type-${type} ${unread ? "is-unread" : ""}`}
                    >
                      <button
                        type="button"
                        className="notification-open"
                        disabled={busy}
                        onClick={() => open(item)}
                      >
                        <span className="notification-kind-icon">
                          <Icon />
                        </span>
                        <span className="notification-content">
                          <span className="notification-title">
                            <strong>{item.title || "Activity update"}</strong>
                            {unread && <i aria-label="Unread notification" />}
                          </span>
                          <span className="notification-body">{item.body}</span>
                          <time
                            dateTime={chatIsoDate(item.created_at)}
                            title={chatFullDate(item.created_at)}
                          >
                            {chatDateLabel(item.created_at) === "Today"
                              ? chatTimeLabel(item.created_at)
                              : chatFullDate(item.created_at)}
                          </time>
                        </span>
                        <FaArrowRight className="notification-arrow" />
                      </button>
                      {unread && (
                        <button
                          type="button"
                          className="notification-mark"
                          disabled={busy}
                          onClick={() => mark(item)}
                          aria-label={`Mark ${item.title || "notification"} as read`}
                          title="Mark as read"
                        >
                          <FaCheck />
                        </button>
                      )}
                    </article>
                  );
                })}
              </section>
            ))
          ) : (
            <div className="notifications-empty">
              <FaCheckDouble />
              <h3>{items.length ? "You’re all caught up" : "Your inbox is clear"}</h3>
              <p>
                {items.length
                  ? "No updates match these filters. Try another category or search."
                  : "Messages, assignments and reviews will appear here as your team works."}
              </p>
              {items.length > 0 && (
                <button type="button" onClick={reset}>
                  Clear filters
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
