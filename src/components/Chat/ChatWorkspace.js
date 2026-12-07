import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FaArrowDown,
  FaArrowLeft,
  FaComments,
  FaCompress,
  FaEdit,
  FaEllipsisV,
  FaExpand,
  FaInfoCircle,
  FaPaperPlane,
  FaPlus,
  FaReply,
  FaSearch,
  FaSignOutAlt,
  FaSmile,
  FaTrash,
  FaUserMinus,
  FaUserShield,
  FaUsers,
} from "react-icons/fa";
import { usePermissions } from "../../auth/PermissionContext";
import {
  addConversationMembers,
  createConversation,
  deleteConversationForMe,
  deleteEmptyDiscussion,
  deleteMessage,
  editMessage,
  exitGroup,
  getConversationMembers,
  getConversations,
  getMessageReceipts,
  getMessages,
  markRead,
  removeConversationMember,
  searchChatUsers,
  sendMessage,
  setConversationMemberRole,
} from "../../api/chatApi";
import "../../styles/Dashboard/chat.css";
import "../../styles/Dashboard/chat-workplace.css";
import {
  chatDateKey as dateKey,
  chatDateLabel as dateLabel,
  chatTimeLabel as timeLabel,
  chatFullDate,
  chatIsoDate,
  chatInitials,
} from "./chatDates";
import NewDiscussionModal from "../Discussion/NewDiscussionModal";
const errorText = (e) => e?.response?.data?.message || "Chat is temporarily unavailable.";
const receiptTime = (value) => (value ? chatFullDate(value) : "Not yet");
const CHAT_EMOJIS = [
  "😀",
  "😂",
  "😍",
  "😊",
  "👍",
  "👏",
  "🙏",
  "🎉",
  "❤️",
  "🔥",
  "✅",
  "🤝",
  "👋",
  "💼",
  "📌",
  "🚀",
  "💯",
  "😮",
  "😢",
  "😡",
];
export default function ChatWorkspace() {
  const { user, can } = usePermissions(),
    [params, setParams] = useSearchParams(),
    [items, setItems] = useState([]),
    [active, setActive] = useState(null),
    [messages, setMessages] = useState([]),
    [members, setMembers] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [text, setText] = useState(""),
    [query, setQuery] = useState(""),
    [modal, setModal] = useState(false),
    [mode, setMode] = useState("direct"),
    [users, setUsers] = useState([]),
    [userQuery, setUserQuery] = useState(""),
    [selected, setSelected] = useState([]),
    [groupName, setGroupName] = useState(""),
    [sending, setSending] = useState(false),
    [reply, setReply] = useState(null),
    [messageMenu, setMessageMenu] = useState(null),
    [chatMenu, setChatMenu] = useState(false),
    [discussionOpen, setDiscussionOpen] = useState(false),
    [category, setCategory] = useState("direct"),
    [receiptInfo, setReceiptInfo] = useState(null),
    [receiptLoading, setReceiptLoading] = useState(false),
    [chatInfo, setChatInfo] = useState(false),
    [emojiOpen, setEmojiOpen] = useState(false),
    [fullScreen, setFullScreen] = useState(false),
    [chatOnly, setChatOnly] = useState(false),
    end = useRef(null),
    messageInput = useRef(null),
    chatShell = useRef(null);
  const [messageQuery, setMessageQuery] = useState(""),
    [searchOpen, setSearchOpen] = useState(false),
    [messageLoading, setMessageLoading] = useState(false),
    [hasOlder, setHasOlder] = useState(false),
    [olderLoading, setOlderLoading] = useState(false),
    [unseen, setUnseen] = useState(false),
    [, setCalendarDay] = useState(dateKey(new Date()));
  const messageViewport = useRef(null),
    nearBottom = useRef(true),
    activeId = useRef(null),
    lastRendered = useRef({}),
    pendingScroll = useRef(null),
    historyInitialized = useRef(false);
  activeId.current = active?.id;
  useLayoutEffect(() => {
    const shell = chatShell.current;
    if (!shell) return;
    let frame;
    const measure = () => {
      const viewport = window.visualViewport;
      let bottom = (viewport?.offsetTop || 0) + (viewport?.height || window.innerHeight);
      const top = Math.max(0, shell.getBoundingClientRect().top);
      if (window.innerWidth <= 700) {
        let node = document.elementFromPoint?.(
          window.innerWidth / 2,
          Math.min(bottom, window.innerHeight) - 2
        );
        while (node && node !== document.body) {
          const rect = node.getBoundingClientRect();
          if (
            getComputedStyle(node).position === "fixed" &&
            rect.top > bottom / 2 &&
            rect.width > window.innerWidth * 0.7
          ) {
            bottom = Math.min(bottom, rect.top);
            break;
          }
          node = node.parentElement;
        }
        const assistant = document
          .querySelector(".app-assistant:not(.open) .app-assistant-launch")
          ?.getBoundingClientRect();
        if (assistant && assistant.top > top + 220) bottom = Math.min(bottom, assistant.top);
      }
      shell.style.setProperty("--chat-available-height", `${Math.max(220, bottom - top - 12)}px`);
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    measure();
    schedule();
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    const header = document.querySelector(".e2e_navbar_container");
    if (header) observer?.observe(header);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
      observer?.disconnect();
    };
  }, [active?.id, fullScreen, chatOnly]);
  useEffect(() => {
    const update = () => setCalendarDay(dateKey(new Date()));
    const timer = setInterval(update, 60000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", update);
    };
  }, []);
  useEffect(() => {
    setMessages([]);
    setMembers([]);
    setMessageQuery("");
    setSearchOpen(false);
    setReply(null);
    setText("");
    setHasOlder(false);
    setOlderLoading(false);
    historyInitialized.current = false;
    pendingScroll.current = null;
    setUnseen(false);
    setMessageLoading(Boolean(active?.id));
    nearBottom.current = true;
    lastRendered.current = {};
  }, [active?.id]);
  useLayoutEffect(() => {
    if (pendingScroll.current && messageViewport.current) {
      const box = messageViewport.current,
        old = pendingScroll.current;
      box.scrollTop = old.top + box.scrollHeight - old.height;
      pendingScroll.current = null;
    }
  }, [messages]);
  const jumpToLatest = useCallback(() => {
    nearBottom.current = true;
    setUnseen(false);
    const box = messageViewport.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, []);
  const loadOlder = async () => {
    if (!active || olderLoading || !messages.length) return;
    const id = active.id,
      box = messageViewport.current;
    setOlderLoading(true);
    try {
      const rows = await getMessages(id, messages[0].id);
      if (activeId.current !== id) return;
      if (box) pendingScroll.current = { top: box.scrollTop, height: box.scrollHeight };
      setMessages((current) => {
        const ids = new Set(current.map((m) => String(m.id)));
        return [...rows.filter((m) => !ids.has(String(m.id))), ...current];
      });
      setHasOlder(rows.length === 50);
    } catch (e) {
      if (activeId.current === id) setError(errorText(e));
    } finally {
      if (activeId.current === id) setOlderLoading(false);
    }
  };
  const receiptState = (m) => {
      const recipients = Number(m.recipient_count || 0),
        read = Number(m.read_count || 0),
        delivered = Number(m.delivered_count || 0);
      if (recipients > 0 && read >= recipients) return "read";
      if (recipients > 0 && delivered >= recipients) return "delivered";
      return "sent";
    },
    receiptLabel = (m) => ({ sent: "Sent", delivered: "Delivered", read: "Read" })[receiptState(m)];
  const mine = (m) => Number(m.sender_id) === Number(user?.id),
    displayName = (id) =>
      Number(id) === Number(user?.id)
        ? "You"
        : members.find((x) => Number(x.user_id) === Number(id))?.nick_name || "Participant";
  const loadList = useCallback(async () => {
    try {
      const rows = await getConversations();
      setItems(rows);
      const wanted = Number(params.get("conversation"));
      setActive(
        (current) =>
          rows.find((x) => Number(x.id) === (wanted || Number(current?.id))) || rows[0] || null
      );
      setError("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [params]);
  const loadMessages = useCallback(
    async (silent = false) => {
      if (!active?.id) return;
      const id = active.id;
      try {
        const [rows, people] = await Promise.all([getMessages(id), getConversationMembers(id)]);
        if (activeId.current !== id) return;
        setMessages((current) => {
          const first = Number(rows[0]?.id || 0);
          return [...current.filter((m) => first && Number(m.id) < first), ...rows];
        });
        if (!historyInitialized.current) {
          setHasOlder(rows.length === 50);
          historyInitialized.current = true;
        }
        setMembers(people);
        await markRead(id);
        if (activeId.current === id && !silent) setError("");
      } catch (e) {
        if (activeId.current === id && !silent) setError(errorText(e));
      } finally {
        if (activeId.current === id) setMessageLoading(false);
      }
    },
    [active?.id]
  );

  useEffect(() => {
    loadList();
    return undefined;
  }, [loadList]);
  useEffect(() => {
    loadMessages();
    const t = setInterval(() => document.visibilityState === "visible" && loadMessages(true), 4000);
    return () => clearInterval(t);
  }, [loadMessages]);
  useEffect(() => {
    const last = messages[messages.length - 1]?.id;
    if (!last || messageQuery) return;
    const previous = lastRendered.current;
    const changed = previous.id !== active?.id || previous.last !== last;
    lastRendered.current = { id: active?.id, last };
    if (changed) {
      if (nearBottom.current) jumpToLatest();
      else setUnseen(true);
    }
  }, [messages, active?.id, messageQuery, jumpToLatest]);
  useEffect(() => {
    if (!modal || userQuery.trim().length < 2) {
      setUsers([]);
      return undefined;
    }
    const t = setTimeout(
      () =>
        searchChatUsers(userQuery)
          .then(setUsers)
          .catch(() => setUsers([])),
      250
    );
    return () => clearTimeout(t);
  }, [modal, userQuery]);
  useEffect(() => {
    const close = () => {
      setMessageMenu(null);
      setChatMenu(false);
      setEmojiOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  useEffect(() => {
    const sync = () => {
      const active = Boolean(document.fullscreenElement);
      setFullScreen(active);
      if (!active) setChatOnly(true);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (active?.type) setCategory(active.type === "contextual" ? "contextual" : active.type);
  }, [active?.type]);
  const discardEmpty = (conversation) => {
      if (conversation?.type === "contextual" && !messages.length)
        deleteEmptyDiscussion(conversation.id)
          .then(loadList)
          .catch(() => {});
    },
    closeActive = () => {
      discardEmpty(active);
      setActive(null);
      setParams({});
    };
  const toggleFullScreen = async () => {
    const shell = chatShell.current;
    if (!shell) return;
    if (document.fullscreenElement) {
      setChatOnly(true);
      await document.exitFullscreen?.().catch(() => {});
      setFullScreen(false);
      return;
    }
    if (shell.requestFullscreen) {
      try {
        await shell.requestFullscreen();
        setFullScreen(true);
        return;
      } catch (_error) {}
    }
    setFullScreen((value) => !value);
  };
  const choose = (x) => {
      if (active?.id !== x.id) discardEmpty(active);
      setActive(x);
      setParams({ conversation: x.id });
      setChatMenu(false);
      setChatInfo(false);
    },
    reset = () => {
      setModal(false);
      setSelected([]);
      setGroupName("");
      setUserQuery("");
    };
  const startDirect = async (u) => {
      try {
        const x = await createConversation({ type: "direct", member_ids: [u.id] });
        reset();
        await loadList();
        setParams({ conversation: x.id });
      } catch (e) {
        setError(errorText(e));
      }
    },
    createGroup = async () => {
      if (!groupName.trim() || !selected.length) return;
      try {
        const x = await createConversation({
          type: "group",
          name: groupName.trim(),
          description: "Enterprise team conversation",
          member_ids: selected,
        });
        reset();
        await loadList();
        setParams({ conversation: x.id });
      } catch (e) {
        setError(errorText(e));
      }
    },
    addMembers = async () => {
      try {
        await addConversationMembers(active.id, selected);
        reset();
        loadMessages();
      } catch (e) {
        setError(errorText(e));
      }
    };
  const openReceiptInfo = async (message) => {
    setMessageMenu(null);
    setReceiptLoading(true);
    setReceiptInfo({ message, data: null });
    try {
      const data = await getMessageReceipts(message.id);
      setReceiptInfo({ message, data });
    } catch (e) {
      setReceiptInfo(null);
      setError(errorText(e));
    } finally {
      setReceiptLoading(false);
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !active || sending) return;
    nearBottom.current = true;
    setSending(true);
    setEmojiOpen(false);
    setText("");
    if (messageInput.current) messageInput.current.style.height = "36px";
    try {
      await sendMessage(active.id, {
        body,
        client_id: crypto.randomUUID(),
        reply_to_id: reply?.id,
      });
      setReply(null);
      await Promise.all([loadMessages(), loadList()]);
    } catch (e) {
      setText(body);
      setError("Message failed to send. Retry when connected.");
    } finally {
      setSending(false);
    }
  };
  const edit = async (m) => {
      const body = window.prompt("Edit message", m.body);
      if (body === null || !body.trim()) return;
      try {
        await editMessage(m.id, body.trim());
        loadMessages();
      } catch (e) {
        setError(errorText(e));
      }
    },
    removeMessage = async (m) => {
      if (!window.confirm("Delete this message for everyone in this conversation?")) return;
      try {
        await deleteMessage(m.id);
        loadMessages();
      } catch (e) {
        setError(errorText(e));
      }
    };
  const changeMemberRole = async (member) => {
    const role = member.role === "admin" ? "member" : "admin",
      action =
        role === "admin"
          ? "make this participant an admin"
          : "remove admin permission from this participant";
    if (!window.confirm(`Are you sure you want to ${action}?`)) return;
    try {
      await setConversationMemberRole(active.id, member.user_id, role);
      await loadMessages();
    } catch (e) {
      setError(errorText(e));
    }
  };
  const deleteChat = async () => {
      if (!window.confirm("Delete this chat for you? Other participants will keep their copy."))
        return;
      try {
        await deleteConversationForMe(active.id);
        setActive(null);
        setParams({});
        loadList();
      } catch (e) {
        setError(errorText(e));
      }
    },
    leave = async () => {
      if (!window.confirm("Exit this group?")) return;
      try {
        await exitGroup(active.id);
        setActive(null);
        setParams({});
        loadList();
      } catch (e) {
        setError(errorText(e));
      }
    },
    removeMember = async (member) => {
      if (!window.confirm(`Remove ${member.nick_name} from this conversation?`)) return;
      try {
        await removeConversationMember(active.id, member.user_id);
        loadMessages();
      } catch (e) {
        setError(errorText(e));
      }
    };
  const categoryItems = items.filter((x) => x.type === category),
    shown = categoryItems.filter((x) => (x.name || "").toLowerCase().includes(query.toLowerCase())),
    counts = {
      direct: items.filter((x) => x.type === "direct").length,
      group: items.filter((x) => x.type === "group").length,
      contextual: items.filter((x) => x.type === "contextual").length,
    };
  const visibleMessages = messages.filter(
    (m) =>
      !messageQuery.trim() ||
      (m.status === "active" ? m.body || "" : "This message was deleted.")
        .toLowerCase()
        .includes(messageQuery.trim().toLowerCase())
  );
  let previousDate = "";
  return (
    <main
      ref={chatShell}
      className={`chat-shell ${fullScreen || chatOnly ? "chat-fullscreen" : ""}`}
    >
      <aside className={"chat-conversations " + (active ? "mobile-hidden" : "")}>
        <header>
          <div>
            <small>COMMUNICATION</small>
            <h1>
              <FaComments /> Chat
            </h1>
          </div>
          <button
            onClick={() => {
              if (category === "contextual") setDiscussionOpen(true);
              else {
                setMode(category === "group" ? "group" : "direct");
                setModal(true);
              }
            }}
            aria-label={
              category === "direct"
                ? "New direct chat"
                : category === "group"
                  ? "New group"
                  : "New discussion"
            }
          >
            <FaPlus />
          </button>
        </header>
        <nav className="chat-kinds" aria-label="Conversation types">
          <button
            className={category === "direct" ? "active" : ""}
            onClick={() => {
              discardEmpty(active);
              setCategory("direct");
              setActive(null);
            }}
          >
            <span>Direct</span>
            <b>{counts.direct}</b>
          </button>
          <button
            className={category === "group" ? "active" : ""}
            onClick={() => {
              discardEmpty(active);
              setCategory("group");
              setActive(null);
            }}
          >
            <span>Groups</span>
            <b>{counts.group}</b>
          </button>
          <button
            className={category === "contextual" ? "active" : ""}
            onClick={() => {
              discardEmpty(active);
              setCategory("contextual");
              setActive(null);
            }}
          >
            <span>Discussions</span>
            <b>{counts.contextual}</b>
          </button>
        </nav>
        <label className="chat-search">
          <FaSearch />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              category === "direct"
                ? "Search direct chats"
                : category === "group"
                  ? "Search groups and teams"
                  : "Search record discussions"
            }
          />
        </label>
        <div className="chat-list-heading">
          <div>
            <strong>
              {category === "direct"
                ? "Direct messages"
                : category === "group"
                  ? "Groups & teams"
                  : "Record discussions"}
            </strong>
            <small>
              {category === "direct"
                ? "Private one-to-one conversations"
                : category === "group"
                  ? "Shared conversations with your teams"
                  : "Submission and candidate conversations"}
            </small>
          </div>
        </div>
        <button
          className="chat-category-create"
          onClick={() => {
            if (category === "contextual") setDiscussionOpen(true);
            else {
              setMode(category === "group" ? "group" : "direct");
              setModal(true);
            }
          }}
        >
          <FaPlus />{" "}
          {category === "direct"
            ? "New direct chat"
            : category === "group"
              ? "New group / team"
              : "New record discussion"}
        </button>
        <div className="chat-category-list">
          {loading ? (
            <p className="chat-empty">Loading conversations...</p>
          ) : shown.length ? (
            shown.map((x) => (
              <button
                className={"chat-item " + (active?.id === x.id ? "active" : "")}
                onClick={() => choose(x)}
                key={x.id}
              >
                <span className={`chat-avatar chat-avatar-${category}`}>
                  {chatInitials(x.name)}
                </span>
                <span className="chat-item-summary">
                  <span className="chat-item-top">
                    <strong>{x.name}</strong>
                    {x.last_message_at && (
                      <time
                        dateTime={chatIsoDate(x.last_message_at)}
                        title={chatFullDate(x.last_message_at)}
                      >
                        {dateLabel(x.last_message_at) === "Today"
                          ? timeLabel(x.last_message_at)
                          : dateLabel(x.last_message_at)}
                      </time>
                    )}
                  </span>
                  <small>{x.last_message || x.context_title || "Start the conversation"}</small>
                </span>
                {Number(x.unread_count) > 0 && <b>{x.unread_count}</b>}
              </button>
            ))
          ) : (
            <div className="chat-category-empty">
              <span>{category === "group" ? <FaUsers /> : <FaComments />}</span>
              <strong>
                {query
                  ? "No matching conversations"
                  : category === "direct"
                    ? "No direct chats yet"
                    : category === "group"
                      ? "No groups yet"
                      : "No discussions yet"}
              </strong>
              <small>
                {query
                  ? "Try a different search."
                  : category === "direct"
                    ? "Start a private conversation with an employee."
                    : category === "group"
                      ? "Create a team group and add its members."
                      : "Start a discussion for a submission or candidate."}
              </small>
            </div>
          )}
        </div>
      </aside>
      <section className={"chat-window " + (!active ? "mobile-hidden" : "")}>
        {active ? (
          <>
            <header>
              <button
                className="chat-back"
                aria-label="Back to conversations"
                onClick={closeActive}
              >
                ‹
              </button>
              <span className="chat-avatar">{chatInitials(active.name)}</span>
              <div>
                <h2>{active.name}</h2>
                <small>
                  {active.type === "direct"
                    ? "Direct conversation"
                    : active.type === "group"
                      ? "Team conversation"
                      : "Record discussion"}
                  {active.context_title ? " · " + active.context_title : ""}
                  {active.type === "group" ? ` · ${members.length} members` : ""}
                </small>
              </div>
              <div className="chat-header-actions">
                <button
                  type="button"
                  aria-label="Search messages"
                  aria-pressed={searchOpen}
                  onClick={() => {
                    setSearchOpen((value) => !value);
                    setMessageQuery("");
                  }}
                >
                  <FaSearch />
                </button>
                {chatOnly ? (
                  <button
                    onClick={() => setChatOnly(false)}
                    aria-label="Back to dashboard"
                    title="Back to dashboard"
                  >
                    <FaArrowLeft />
                  </button>
                ) : (
                  <button
                    onClick={toggleFullScreen}
                    aria-label={fullScreen ? "Exit full screen" : "Open full screen"}
                    title={fullScreen ? "Exit full screen" : "Full screen"}
                  >
                    {fullScreen ? <FaCompress /> : <FaExpand />}
                  </button>
                )}
                {["group", "contextual"].includes(active.type) &&
                  ["owner", "admin"].includes(active.role) && (
                    <button
                      onClick={() => {
                        setMode("members");
                        setModal(true);
                      }}
                      aria-label="Add members"
                    >
                      <FaUsers />
                    </button>
                  )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setChatMenu((v) => !v);
                  }}
                  aria-label="Conversation options"
                >
                  <FaEllipsisV />
                </button>
                {chatMenu && (
                  <div className="chat-options">
                    <button
                      onClick={() => {
                        setChatMenu(false);
                        setChatInfo(true);
                      }}
                    >
                      <FaInfoCircle /> Chat info
                    </button>
                    <button onClick={deleteChat}>
                      <FaTrash /> Delete chat for me
                    </button>
                    {active.type === "group" && (
                      <button onClick={leave}>
                        <FaSignOutAlt /> Exit group
                      </button>
                    )}
                  </div>
                )}
              </div>
            </header>
            {error && (
              <p className="chat-error" role="alert">
                {error}
              </p>
            )}
            {searchOpen && (
              <label className="chat-message-search">
                <FaSearch />
                <input
                  autoFocus
                  aria-label="Search this conversation"
                  placeholder="Search this conversation"
                  value={messageQuery}
                  onChange={(e) => setMessageQuery(e.target.value)}
                />
                <small>
                  {visibleMessages.length} {messageQuery ? "matches" : "loaded messages"}
                </small>
                <button
                  type="button"
                  aria-label="Close message search"
                  onClick={() => {
                    setSearchOpen(false);
                    setMessageQuery("");
                  }}
                >
                  ×
                </button>
              </label>
            )}
            <div
              ref={messageViewport}
              className="chat-messages"
              aria-label="Conversation messages"
              aria-live="polite"
              aria-busy={messageLoading}
              onScroll={(e) => {
                const box = e.currentTarget;
                nearBottom.current = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
                if (nearBottom.current) setUnseen(false);
              }}
            >
              {hasOlder && !messageQuery && (
                <button
                  type="button"
                  className="chat-history-button"
                  disabled={olderLoading}
                  onClick={loadOlder}
                >
                  {olderLoading ? "Loading earlier messages…" : "Load earlier messages"}
                </button>
              )}
              {messageLoading ? (
                <p className="chat-empty" role="status">
                  Loading messages…
                </p>
              ) : visibleMessages.length ? (
                visibleMessages.map((m) => {
                  const key = dateKey(m.created_at),
                    separator = key !== previousDate;
                  previousDate = key;
                  const own = mine(m);
                  return (
                    <Fragment key={m.id}>
                      {separator && (
                        <div className="chat-date-separator">
                          <span title={chatFullDate(m.created_at)}>{dateLabel(m.created_at)}</span>
                        </div>
                      )}
                      <article className={`chat-message ${own ? "mine" : "theirs"}`}>
                        <div className="chat-message-meta">
                          {active.type !== "direct" && !own && <strong>{m.sender_name}</strong>}
                          <time
                            dateTime={chatIsoDate(m.created_at)}
                            title={chatFullDate(m.created_at)}
                          >
                            {timeLabel(m.created_at)}
                          </time>
                          {own && (
                            <button
                              type="button"
                              className={`chat-receipt chat-receipt-${receiptState(m)}`}
                              title={`${receiptLabel(m)} · Open message info`}
                              aria-label={`${receiptLabel(m)}. Open message info`}
                              onClick={() => openReceiptInfo(m)}
                            >
                              <span aria-hidden="true">
                                {receiptState(m) === "sent" ? "✓" : "✓✓"}
                              </span>
                            </button>
                          )}
                        </div>
                        {m.reply_body && (
                          <blockquote>
                            <strong>{displayName(m.reply_sender_id)}</strong>
                            {m.reply_body}
                          </blockquote>
                        )}
                        <p>
                          {m.status === "deleted" || m.status === "moderated"
                            ? "This message was deleted."
                            : m.body}
                        </p>
                        {m.edited_at && <small>Edited</small>}
                        {m.status === "active" && (
                          <div className="chat-message-actions">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setMessageMenu(messageMenu === m.id ? null : m.id);
                              }}
                              aria-label="Message options"
                            >
                              <FaEllipsisV />
                            </button>
                            {messageMenu === m.id && (
                              <div className="chat-options">
                                <button
                                  onClick={() => {
                                    setReply(m);
                                    setMessageMenu(null);
                                  }}
                                >
                                  <FaReply /> Reply
                                </button>
                                {own && (
                                  <button onClick={() => openReceiptInfo(m)}>
                                    <FaInfoCircle /> Message info
                                  </button>
                                )}
                                {own && can("chat", "edit") && (
                                  <button onClick={() => edit(m)}>
                                    <FaEdit /> Edit
                                  </button>
                                )}
                                {own && can("chat", "delete") && (
                                  <button onClick={() => removeMessage(m)}>
                                    <FaTrash /> Delete for everyone
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    </Fragment>
                  );
                })
              ) : (
                <p className="chat-empty">
                  {messageQuery
                    ? "No messages match your search."
                    : "No messages yet. Start the conversation."}
                </p>
              )}
              <div ref={end} />
            </div>
            {unseen && !messageQuery && (
              <button type="button" className="chat-jump-latest" onClick={jumpToLatest}>
                <FaArrowDown />
                New messages · Jump to latest
              </button>
            )}
            {reply && (
              <div className="chat-reply-bar">
                <span>
                  Replying to <strong>{mine(reply) ? "yourself" : reply.sender_name}</strong>:{" "}
                  {reply.body}
                </span>
                <button onClick={() => setReply(null)}>×</button>
              </div>
            )}
            <form className="chat-composer" onSubmit={submit}>
              <div className="chat-input-shell">
                <button
                  type="button"
                  className="chat-emoji-button"
                  aria-label="Choose emoji"
                  aria-expanded={emojiOpen}
                  onClick={(event) => {
                    event.stopPropagation();
                    setEmojiOpen((value) => !value);
                  }}
                >
                  <FaSmile />
                </button>
                {emojiOpen && (
                  <div className="chat-emoji-picker" onClick={(event) => event.stopPropagation()}>
                    <header>
                      <strong>Emojis</strong>
                      <small>Choose an emoji</small>
                    </header>
                    <div>
                      {CHAT_EMOJIS.map((emoji) => (
                        <button
                          type="button"
                          key={emoji}
                          onClick={() => setText((value) => value + emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <textarea
                  ref={messageInput}
                  rows="1"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      submit(e);
                    }
                  }}
                  maxLength={10000}
                  placeholder="Type a message"
                  aria-label="Message. Enter to send, Shift Enter for a new line."
                />
                <button
                  type="submit"
                  className="chat-send-button"
                  aria-label="Send message"
                  disabled={!text.trim() || sending}
                >
                  <FaPaperPlane />
                </button>
              </div>
              <small className="chat-composer-hint">
                Enter to send · Shift + Enter for a new line · Times in your local timezone
              </small>
            </form>
          </>
        ) : (
          <div className="chat-welcome">
            <FaComments />
            <h2>Your conversations</h2>
            <p>Direct chats, team groups, and record discussions.</p>
          </div>
        )}
      </section>
      {active && (
        <aside className="chat-details">
          <FaUsers />
          <h3>Conversation details</h3>
          {active.context_title && (
            <>
              <small>Related record</small>
              <p>{active.context_title}</p>
            </>
          )}
          <h4>Members</h4>
          {members.map((x) => (
            <div className="chat-member" key={x.user_id}>
              <span className="chat-avatar">{x.nick_name[0]}</span>
              <span>
                <strong>{Number(x.user_id) === Number(user?.id) ? "You" : x.nick_name}</strong>
                <small>
                  {x.role} · {x.position_name || "Employee"}
                </small>
              </span>
              {["group", "contextual"].includes(active.type) &&
                ["owner", "admin"].includes(active.role) &&
                Number(x.user_id) !== Number(user?.id) &&
                x.role !== "owner" && (
                  <button onClick={() => removeMember(x)} aria-label={`Remove ${x.nick_name}`}>
                    <FaUserMinus />
                  </button>
                )}
            </div>
          ))}
          {active.context_url && <a href={active.context_url}>View related record</a>}
        </aside>
      )}
      {chatInfo && active && (
        <div className="chat-modal chat-info-modal" onMouseDown={() => setChatInfo(false)}>
          <section onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <div>
                <small>CONVERSATION DETAILS</small>
                <h2>
                  <FaInfoCircle /> Chat info
                </h2>
              </div>
              <button onClick={() => setChatInfo(false)}>×</button>
            </header>
            <div className="chat-info-profile">
              <span className={`chat-avatar chat-avatar-${active.type}`}>
                {chatInitials(active.name)}
              </span>
              <h3>{active.name}</h3>
              <p>
                {active.type === "direct"
                  ? "Direct conversation"
                  : active.type === "group"
                    ? `Group · ${members.length} participants`
                    : "Record discussion"}
              </p>
            </div>
            {active.description && (
              <section className="chat-info-section">
                <small>ABOUT</small>
                <p>{active.description}</p>
              </section>
            )}
            {active.context_title && (
              <section className="chat-info-section chat-info-context">
                <small>RELATED RECORD</small>
                <strong>{active.context_title}</strong>
                {active.context_url && <a href={active.context_url}>Open related record</a>}
              </section>
            )}
            <section className="chat-info-section">
              <div className="chat-info-section-title">
                <div>
                  <small>PARTICIPANTS</small>
                  <strong>
                    {members.length} member{members.length === 1 ? "" : "s"}
                  </strong>
                </div>
                {["group", "contextual"].includes(active.type) &&
                  ["owner", "admin"].includes(active.role) && (
                    <button
                      onClick={() => {
                        setChatInfo(false);
                        setMode("members");
                        setModal(true);
                      }}
                    >
                      <FaPlus /> Add
                    </button>
                  )}
              </div>
              <div className="chat-info-members">
                {members.map((member) => (
                  <article key={member.user_id}>
                    <span className="chat-avatar">{member.nick_name?.[0] || "?"}</span>
                    <div>
                      <strong>
                        {Number(member.user_id) === Number(user?.id) ? "You" : member.nick_name}
                      </strong>
                      <small>{member.position_name || member.email || "Employee"}</small>
                    </div>
                    <div className="chat-info-member-actions">
                      <em>{member.role}</em>
                      {active.role === "owner" &&
                        Number(member.user_id) !== Number(user?.id) &&
                        member.role !== "owner" && (
                          <button
                            title={
                              member.role === "admin" ? "Remove admin permission" : "Make admin"
                            }
                            onClick={() => changeMemberRole(member)}
                          >
                            <FaUserShield />{" "}
                            {member.role === "admin" ? "Remove admin" : "Make admin"}
                          </button>
                        )}
                      {["owner", "admin"].includes(active.role) &&
                        Number(member.user_id) !== Number(user?.id) &&
                        member.role !== "owner" &&
                        (active.role === "owner" || member.role === "member") && (
                          <button
                            className="remove"
                            title={`Remove ${member.nick_name}`}
                            onClick={() => removeMember(member)}
                          >
                            <FaUserMinus /> Remove
                          </button>
                        )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
            <footer className="chat-info-actions">
              <button
                className="danger"
                onClick={() => {
                  setChatInfo(false);
                  deleteChat();
                }}
              >
                <FaTrash /> Delete chat for me
              </button>
              {active.type === "group" && (
                <button
                  className="danger"
                  onClick={() => {
                    setChatInfo(false);
                    leave();
                  }}
                >
                  <FaSignOutAlt /> Exit group
                </button>
              )}
            </footer>
          </section>
        </div>
      )}{" "}
      {receiptInfo && (
        <div className="chat-modal chat-receipt-modal" onMouseDown={() => setReceiptInfo(null)}>
          <section onMouseDown={(event) => event.stopPropagation()}>
            <header>
              <div>
                <small>MESSAGE DETAILS</small>
                <h2>
                  <FaInfoCircle /> Message info
                </h2>
              </div>
              <button onClick={() => setReceiptInfo(null)}>×</button>
            </header>
            <article className="chat-info-message">
              <p>{receiptInfo.message.body}</p>
              <time>
                Sent {receiptTime(receiptInfo.data?.sent_at || receiptInfo.message.created_at)}
              </time>
            </article>
            {receiptLoading ? (
              <p className="chat-empty">Loading delivery information...</p>
            ) : (
              <div className="chat-receipt-people">
                {receiptInfo.data?.recipients?.length ? (
                  receiptInfo.data.recipients.map((person) => (
                    <article key={person.user_id}>
                      <span className="chat-avatar">{person.nick_name?.[0] || "?"}</span>
                      <div>
                        <strong>{person.nick_name}</strong>
                        <small>{person.position_name || person.email}</small>
                        <dl>
                          <div className={Number(person.delivered) ? "complete" : ""}>
                            <dt>✓✓ Delivered</dt>
                            <dd>{receiptTime(person.delivered_at)}</dd>
                          </div>
                          <div className={Number(person.is_read) ? "complete read" : ""}>
                            <dt>✓✓ Read</dt>
                            <dd>{receiptTime(person.read_at)}</dd>
                          </div>
                        </dl>
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="chat-empty">This conversation has no other active participants.</p>
                )}
              </div>
            )}
          </section>
        </div>
      )}{" "}
      <NewDiscussionModal
        open={discussionOpen}
        onClose={() => setDiscussionOpen(false)}
        onCreated={(id) => {
          setDiscussionOpen(false);
          setParams({ conversation: id });
          loadList();
        }}
      />
      {modal && (
        <div className="chat-modal" onMouseDown={reset}>
          <section onMouseDown={(e) => e.stopPropagation()}>
            <header>
              <h2>{mode === "members" ? "Add group members" : "New conversation"}</h2>
              <button onClick={reset}>×</button>
            </header>
            {mode !== "members" && (
              <div className="chat-mode">
                <button
                  className={mode === "direct" ? "active" : ""}
                  onClick={() => setMode("direct")}
                >
                  Direct
                </button>
                <button
                  className={mode === "group" ? "active" : ""}
                  onClick={() => setMode("group")}
                >
                  Group / Team
                </button>
              </div>
            )}
            {mode === "group" && (
              <input
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Group or team name"
              />
            )}
            <input
              autoFocus
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Search people"
            />
            {users.map((u) => (
              <button
                className={"chat-user " + (selected.includes(u.id) ? "selected" : "")}
                key={u.id}
                onClick={() =>
                  mode === "direct"
                    ? startDirect(u)
                    : setSelected((v) =>
                        v.includes(u.id) ? v.filter((id) => id !== u.id) : [...v, u.id]
                      )
                }
              >
                <span className="chat-avatar">{u.nick_name[0]}</span>
                <span>
                  <strong>{u.nick_name}</strong>
                  <small>{u.position_name || u.email}</small>
                </span>
                {mode !== "direct" && <b>{selected.includes(u.id) ? "Selected" : "Select"}</b>}
              </button>
            ))}
            {mode !== "direct" && (
              <button
                className="chat-create-group"
                disabled={!selected.length || (mode === "group" && !groupName.trim())}
                onClick={mode === "members" ? addMembers : createGroup}
              >
                {mode === "members" ? "Add selected members" : "Create group / team"}
              </button>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
