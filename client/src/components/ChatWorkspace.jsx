import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, BASE_URL } from "../api";
import Avatar from "./Avatar";
import Icon from "./icons";
import { timeAgo } from "./PostCard";
import { useAuth } from "../context/AuthContext";
import { useChat } from "../context/ChatContext";
import "../styles/chat.css";

const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, "");
const MAX_MESSAGE_CHARS = 2000;
const MB = 1024 * 1024;
const MEDIA_ACCEPT =
  "image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime";

function formatClock(dateStr) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function resolveMediaUrl(url) {
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `${API_ORIGIN}${url}`;
}

function pickAudioMime() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

export default function ChatWorkspace({
  mode = "drawer",
  conversationId,
  onSelectConversation,
  onPopOut,
  onMinimize,
  onClose,
}) {
  const { user } = useAuth();
  const { subscribe, refreshUnread } = useChat();

  const [conversations, setConversations] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");

  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [threadError, setThreadError] = useState("");

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Pending image/video attachment
  const [pendingFile, setPendingFile] = useState(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState("");

  // Voice recording state
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const recordStartRef = useRef(0);
  const cancelRecordingRef = useRef(false);

  // New chat user search
  const [showNewSearch, setShowNewSearch] = useState(false);
  const [userQuery, setUserQuery] = useState("");
  const [userResults, setUserResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [startingChat, setStartingChat] = useState(false);

  const fileInputRef = useRef(null);
  const userSearchInputRef = useRef(null);
  const bottomRef = useRef(null);
  const activeIdRef = useRef(conversationId || null);
  activeIdRef.current = conversationId || null;

  const stopMediaTracks = useCallback(() => {
    clearInterval(recordTimerRef.current);
    recordTimerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
    setRecordSeconds(0);
  }, []);

  // Clean up object URLs & mic tracks on unmount
  useEffect(() => {
    return () => {
      stopMediaTracks();
    };
  }, [stopMediaTracks]);

  useEffect(() => {
    if (!pendingFile) {
      setPendingPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPendingPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  const loadConversations = useCallback(async () => {
    setListError("");
    try {
      const data = await api("/chat/conversations");
      setConversations(data.conversations || []);
    } catch (err) {
      setListError(err.message);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  // If a conversationId was opened externally (e.g. Profile "Chat" button) and isn't in list yet, refresh inbox
  useEffect(() => {
    if (conversationId && !loadingList && !conversations.some((c) => c._id === conversationId)) {
      loadConversations();
    }
  }, [conversationId, loadingList, conversations, loadConversations]);

  const markConversationRead = useCallback(
    async (convId) => {
      if (!convId) return;
      try {
        await api(`/chat/conversations/${convId}/read`, { method: "POST" });
        setConversations((prev) =>
          prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c)),
        );
        refreshUnread();
      } catch {
        // Non-fatal
      }
    },
    [refreshUnread],
  );

  // Load messages when active conversation changes
  useEffect(() => {
    setPendingFile(null);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      cancelRecordingRef.current = true;
      recorderRef.current.stop();
    }
    stopMediaTracks();

    if (!conversationId) {
      setMessages([]);
      setHasMore(false);
      setThreadError("");
      return;
    }

    let cancelled = false;
    setLoadingMsgs(true);
    setThreadError("");
    setMessages([]);
    setHasMore(false);

    api(`/chat/conversations/${conversationId}/messages?limit=30`)
      .then((data) => {
        if (cancelled) return;
        setMessages(data.messages || []);
        setHasMore(Boolean(data.hasMore));
        markConversationRead(conversationId);
        requestAnimationFrame(() =>
          bottomRef.current?.scrollIntoView({ behavior: "auto" }),
        );
      })
      .catch((err) => {
        if (!cancelled) setThreadError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingMsgs(false);
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId, markConversationRead, stopMediaTracks]);

  // Subscribe to real-time SSE events
  useEffect(() => {
    return subscribe((type, payload) => {
      if (type === "message") {
        const { conversationId: cid, message, lastMessageText, lastMessageAt } = payload;
        const fromMe = String(message?.sender?._id ?? message?.sender) === String(user?._id);
        const isCurrent = activeIdRef.current === cid;

        if (isCurrent) {
          setMessages((prev) => {
            if (prev.some((m) => m._id === message._id)) return prev;
            return [...prev, message];
          });
          requestAnimationFrame(() =>
            bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
          );
          if (!fromMe) markConversationRead(cid);
        }

        setConversations((prev) => {
          const exists = prev.some((c) => c._id === cid);
          if (!exists) {
            loadConversations();
            return prev;
          }
          const updated = prev.map((c) =>
            c._id === cid
              ? {
                  ...c,
                  lastMessageText,
                  lastMessageAt,
                  lastMessageSender: String(message?.sender?._id ?? message?.sender),
                  unreadCount: isCurrent || fromMe ? 0 : (c.unreadCount || 0) + 1,
                }
              : c,
          );
          return updated.sort(
            (a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt),
          );
        });
      } else if (type === "read") {
        const { conversationId: cid, userId: readerId, readAt } = payload;
        setConversations((prev) =>
          prev.map((c) => {
            if (c._id !== cid) return c;
            if (String(readerId) === String(user?._id)) {
              return { ...c, unreadCount: 0 };
            }
            return { ...c, otherLastReadAt: readAt };
          }),
        );
      }
    });
  }, [subscribe, user?._id, markConversationRead, loadConversations]);

  // Debounced user search for "Start new chat"
  useEffect(() => {
    const q = userQuery.trim();
    if (!q) {
      setUserResults([]);
      setSearchingUsers(false);
      return;
    }

    let cancelled = false;
    setSearchingUsers(true);
    const timer = setTimeout(() => {
      api(`/search/suggest?q=${encodeURIComponent(q)}`)
        .then((data) => {
          if (cancelled) return;
          setUserResults(
            (data.users || []).filter((u) => String(u._id) !== String(user?._id)),
          );
        })
        .catch(() => {
          if (!cancelled) setUserResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingUsers(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userQuery, user?._id]);

  const focusNewChat = () => {
    setShowNewSearch(true);
    requestAnimationFrame(() => userSearchInputRef.current?.focus());
  };

  const openChatWithUser = async (username) => {
    setStartingChat(true);
    setListError("");
    try {
      const data = await api("/chat/conversations", {
        method: "POST",
        body: { username },
      });
      const conv = data.conversation;
      setConversations((prev) => [conv, ...prev.filter((c) => c._id !== conv._id)]);
      setUserQuery("");
      setUserResults([]);
      setShowNewSearch(false);
      onSelectConversation(conv._id);
    } catch (err) {
      setListError(err.message);
    } finally {
      setStartingChat(false);
    }
  };

  const loadOlderMessages = async () => {
    if (!conversationId || messages.length === 0 || loadingOlder) return;
    setLoadingOlder(true);
    setThreadError("");
    try {
      const oldestId = messages[0]._id;
      const data = await api(
        `/chat/conversations/${conversationId}/messages?before=${oldestId}&limit=30`,
      );
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m._id));
        const older = (data.messages || []).filter((m) => !seen.has(m._id));
        return [...older, ...prev];
      });
      setHasMore(Boolean(data.hasMore));
    } catch (err) {
      setThreadError(err.message);
    } finally {
      setLoadingOlder(false);
    }
  };

  const uploadMediaBlob = async (blob, { caption = "", duration } = {}) => {
    const token = localStorage.getItem("token");
    const mime = blob.type || "application/octet-stream";
    const headers = {
      "Content-Type": mime,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(caption ? { "X-Caption": encodeURIComponent(caption) } : {}),
      ...(duration ? { "X-Media-Duration": String(duration) } : {}),
    };

    const res = await fetch(`${BASE_URL}/chat/conversations/${conversationId}/media`, {
      method: "POST",
      headers,
      body: blob,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Failed to send media");
    return data.message;
  };

  const handleFilePicked = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setThreadError("");

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      setThreadError("Please choose an image or video file.");
      return;
    }
    const maxBytes = isVideo ? 15 * MB : 10 * MB;
    if (file.size > maxBytes) {
      setThreadError(`File is too large (max ${Math.round(maxBytes / MB)} MB).`);
      return;
    }
    setPendingFile(file);
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const content = draft.trim();
    if ((!content && !pendingFile) || !conversationId || sending) return;

    setSending(true);
    setThreadError("");
    try {
      let msg;
      if (pendingFile) {
        msg = await uploadMediaBlob(pendingFile, { caption: content });
        setPendingFile(null);
      } else {
        const data = await api(`/chat/conversations/${conversationId}/messages`, {
          method: "POST",
          body: { content },
        });
        msg = data.message;
      }
      setDraft("");
      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      requestAnimationFrame(() =>
        bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
      );
    } catch (err) {
      setThreadError(err.message);
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    if (!conversationId || sending || recording) return;
    setThreadError("");

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setThreadError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelRecordingRef.current = false;
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const shouldCancel = cancelRecordingRef.current;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000),
        );
        const rawMime = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: rawMime });
        chunksRef.current = [];
        stopMediaTracks();

        if (shouldCancel || blob.size === 0) return;

        setSending(true);
        setThreadError("");
        try {
          const msg = await uploadMediaBlob(blob, { duration: durationSec });
          setMessages((prev) =>
            prev.some((m) => m._id === msg._id) ? prev : [...prev, msg],
          );
          requestAnimationFrame(() =>
            bottomRef.current?.scrollIntoView({ behavior: "smooth" }),
          );
        } catch (err) {
          setThreadError(err.message);
        } finally {
          setSending(false);
        }
      };

      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 500);
    } catch {
      stopMediaTracks();
      setThreadError("Microphone access denied. Allow mic permission to send voice notes.");
    }
  };

  const cancelVoiceRecording = () => {
    cancelRecordingRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      stopMediaTracks();
    }
  };

  const finishVoiceRecording = () => {
    cancelRecordingRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const activeConv = conversations.find((c) => c._id === conversationId) || null;
  const lastMyMessage = [...messages]
    .reverse()
    .find((m) => String(m.sender?._id ?? m.sender) === String(user?._id));
  const showSeen =
    Boolean(lastMyMessage && activeConv?.otherLastReadAt) &&
    new Date(activeConv.otherLastReadAt).getTime() >=
      new Date(lastMyMessage.createdAt).getTime();

  const shellClass = [
    "chat-shell",
    mode === "drawer" ? "chat-shell-drawer" : "chat-shell-page",
    conversationId ? "chat-has-active" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={shellClass}>
      {/* Left pane: Reddit-style Chats Inbox */}
      <aside className="chat-inbox" aria-label="Conversations">
        <div className="chat-inbox-head">
          <div className="chat-brand">
            <span className="chat-brand-dot" aria-hidden="true">r</span>
            <span className="chat-brand-title">Chats</span>
          </div>
          <button
            type="button"
            className="chat-icon-btn"
            title="Start new chat"
            aria-label="Start new chat"
            onClick={() => {
              setShowNewSearch((v) => {
                const next = !v;
                if (next) requestAnimationFrame(() => userSearchInputRef.current?.focus());
                return next;
              });
            }}
          >
            <Icon name="plus" size={18} />
          </button>
        </div>

        {(showNewSearch || userQuery) && (
          <div className="chat-new-box">
            <div className="chat-user-search">
              <Icon name="search" size={15} className="chat-user-search-icon" />
              <input
                ref={userSearchInputRef}
                type="search"
                placeholder="Type a username..."
                aria-label="Search users to start a chat"
                value={userQuery}
                maxLength={50}
                onChange={(e) => setUserQuery(e.target.value)}
              />
            </div>

            {userQuery.trim() && (
              <div className="chat-user-results">
                {searchingUsers ? (
                  <p className="muted chat-user-status">Searching...</p>
                ) : userResults.length === 0 ? (
                  <p className="muted chat-user-status">No users found</p>
                ) : (
                  userResults.map((u) => (
                    <button
                      key={u._id}
                      type="button"
                      className="chat-user-option"
                      disabled={startingChat}
                      onClick={() => openChatWithUser(u.username)}
                    >
                      <Avatar user={u} size={28} />
                      <span>
                        <strong>u/{u.username}</strong>
                        {u.displayName && <small>{u.displayName}</small>}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {listError && <p className="error chat-pad">{listError}</p>}

        <div className="chat-conv-list">
          {loadingList ? (
            <p className="muted chat-pad">Loading chats...</p>
          ) : conversations.length === 0 ? (
            <p className="muted chat-pad">No chats yet.</p>
          ) : (
            conversations.map((c) => {
              const other = c.otherUser;
              const isSelected = c._id === conversationId;
              return (
                <button
                  key={c._id}
                  type="button"
                  className={`chat-conv-item${isSelected ? " active" : ""}`}
                  onClick={() => onSelectConversation(c._id)}
                >
                  <span className="chat-avatar-wrap">
                    <Avatar user={other || { username: "?" }} size={38} />
                    {other?.online && <span className="chat-online-dot" aria-label="Online" />}
                  </span>
                  <div className="chat-conv-meta">
                    <div className="chat-conv-top">
                      <strong>{other ? `u/${other.username}` : "Deleted user"}</strong>
                      {c.lastMessageAt && (
                        <time dateTime={c.lastMessageAt}>{timeAgo(c.lastMessageAt, true)}</time>
                      )}
                    </div>
                    <div className="chat-conv-bottom">
                      <span className="chat-conv-preview">
                        {c.lastMessageText || "No messages yet"}
                      </span>
                      {c.unreadCount > 0 && (
                        <span className="chat-unread-pill">
                          {c.unreadCount > 99 ? "99+" : c.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right pane: Window controls + Welcome or Active Thread */}
      <section className="chat-thread" aria-label="Messages">
        <header className="chat-thread-head">
          <div className="chat-thread-head-left">
            {conversationId && (
              <button
                type="button"
                className="chat-back-btn"
                aria-label="Back to chats"
                onClick={() => onSelectConversation(null)}
              >
                ←
              </button>
            )}
            {conversationId && activeConv?.otherUser ? (
              <Link
                to={`/u/${encodeURIComponent(activeConv.otherUser.username)}`}
                className="chat-thread-user"
                onClick={() => mode === "drawer" && onMinimize?.()}
              >
                <span className="chat-avatar-wrap">
                  <Avatar user={activeConv.otherUser} size={32} />
                  {activeConv.otherUser.online && <span className="chat-online-dot" />}
                </span>
                <div>
                  <strong>u/{activeConv.otherUser.username}</strong>
                  <span className="muted chat-thread-sub">
                    {activeConv.otherUser.online ? "Online" : "Offline"}
                  </span>
                </div>
              </Link>
            ) : conversationId ? (
              <strong>Chat</strong>
            ) : (
              <span />
            )}
          </div>

          {mode === "drawer" && (
            <div className="chat-window-controls">
              <button
                type="button"
                className="chat-icon-btn"
                title="Open full page"
                aria-label="Open full page chat"
                onClick={onPopOut}
              >
                <Icon name="popout" size={17} />
              </button>
              <button
                type="button"
                className="chat-icon-btn"
                title="Minimize"
                aria-label="Minimize chat"
                onClick={onMinimize}
              >
                <Icon name="chevronDown" size={18} />
              </button>
              <button
                type="button"
                className="chat-icon-btn"
                title="Close"
                aria-label="Close chat"
                onClick={onClose}
              >
                <Icon name="close" size={17} />
              </button>
            </div>
          )}
        </header>

        {!conversationId ? (
          <div className="chat-empty-state">
            <div className="chat-welcome-art" aria-hidden="true">
              <span className="chat-welcome-orb">r</span>
              <Icon name="chat" size={28} className="chat-welcome-bubble" />
            </div>
            <h2>Welcome to chat!</h2>
            <p className="muted">Start a direct chat with other redditors.</p>
            <button type="button" className="chat-start-btn" onClick={focusNewChat}>
              <Icon name="plus" size={16} />
              <span>Start new chat</span>
            </button>
          </div>
        ) : (
          <>
            <div className="chat-messages">
              {hasMore && !loadingMsgs && (
                <div className="chat-load-older">
                  <button
                    type="button"
                    className="chat-pill-btn"
                    onClick={loadOlderMessages}
                    disabled={loadingOlder}
                  >
                    {loadingOlder ? "Loading..." : "Load older messages"}
                  </button>
                </div>
              )}

              {loadingMsgs && <p className="muted chat-pad">Loading messages...</p>}
              {threadError && <p className="error chat-pad">{threadError}</p>}

              {!loadingMsgs && !threadError && messages.length === 0 && (
                <p className="muted chat-pad chat-center">
                  Say hello, share a photo/video, or send a voice message!
                </p>
              )}

              {messages.map((m) => {
                const mine = String(m.sender?._id ?? m.sender) === String(user?._id);
                const isLastMine = lastMyMessage && lastMyMessage._id === m._id;
                const mediaSrc = m.media?.url ? resolveMediaUrl(m.media.url) : "";

                return (
                  <div
                    key={m._id}
                    className={`chat-msg-row ${mine ? "mine" : "theirs"}`}
                  >
                    {!mine && <Avatar user={m.sender || { username: "?" }} size={28} />}
                    <div className="chat-msg-col">
                      <div className={`chat-bubble${m.media ? " chat-bubble-media" : ""}`}>
                        {m.media?.kind === "image" && (
                          <a
                            href={mediaSrc}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="chat-media-link"
                          >
                            <img src={mediaSrc} alt="Shared media" className="chat-media-img" />
                          </a>
                        )}

                        {m.media?.kind === "video" && (
                          <video
                            src={mediaSrc}
                            controls
                            playsInline
                            preload="metadata"
                            className="chat-media-video"
                          />
                        )}

                        {m.media?.kind === "audio" && (
                          <div className="chat-voice-wrap">
                            <div className="chat-voice-head">
                              <Icon name="mic" size={14} />
                              <span>Voice message</span>
                              {m.media.duration ? (
                                <span className="chat-voice-dur">
                                  {formatDuration(m.media.duration)}
                                </span>
                              ) : null}
                            </div>
                            <audio
                              src={mediaSrc}
                              controls
                              preload="metadata"
                              className="chat-media-audio"
                            />
                          </div>
                        )}

                        {m.content && (
                          <p className="chat-bubble-text" dir="auto">
                            {m.content}
                          </p>
                        )}
                      </div>

                      <div className="chat-msg-meta">
                        <time
                          dateTime={m.createdAt}
                          title={new Date(m.createdAt).toLocaleString()}
                        >
                          {formatClock(m.createdAt)}
                        </time>
                        {isLastMine && showSeen && <span className="chat-seen"> · Seen</span>}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div ref={bottomRef} />
            </div>

            {pendingFile && (
              <div className="chat-pending-bar">
                {pendingFile.type.startsWith("image/") ? (
                  <img src={pendingPreviewUrl} alt="Preview" className="chat-pending-thumb" />
                ) : (
                  <span className="chat-pending-video-tag">🎬 Video</span>
                )}
                <div className="chat-pending-info">
                  <strong>{pendingFile.name}</strong>
                  <small className="muted">
                    {(pendingFile.size / MB).toFixed(2)} MB
                  </small>
                </div>
                <button
                  type="button"
                  className="chat-icon-btn"
                  aria-label="Remove attachment"
                  onClick={() => setPendingFile(null)}
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            )}

            {recording ? (
              <div className="chat-composer chat-recording-bar">
                <span className="chat-rec-dot" aria-hidden="true" />
                <span className="chat-rec-label">
                  Recording voice… <strong>{formatDuration(recordSeconds)}</strong>
                </span>
                <button
                  type="button"
                  className="chat-pill-btn"
                  onClick={cancelVoiceRecording}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="chat-send-btn"
                  onClick={finishVoiceRecording}
                >
                  Send voice
                </button>
              </div>
            ) : (
              <form className="chat-composer" onSubmit={handleSend}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={MEDIA_ACCEPT}
                  hidden
                  onChange={handleFilePicked}
                />
                <button
                  type="button"
                  className="chat-icon-btn"
                  title="Attach image or video"
                  aria-label="Attach image or video"
                  disabled={sending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon name="image" size={19} />
                </button>
                <button
                  type="button"
                  className="chat-icon-btn"
                  title="Record voice message"
                  aria-label="Record voice message"
                  disabled={sending || Boolean(pendingFile)}
                  onClick={startVoiceRecording}
                >
                  <Icon name="mic" size={19} />
                </button>
                <textarea
                  rows={1}
                  placeholder={pendingFile ? "Add a caption (optional)..." : "Message"}
                  aria-label="Write a message"
                  value={draft}
                  maxLength={MAX_MESSAGE_CHARS}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                <button
                  type="submit"
                  className="chat-send-btn"
                  aria-label="Send message"
                  disabled={(!draft.trim() && !pendingFile) || sending}
                >
                  {sending ? "..." : <Icon name="send" size={17} />}
                </button>
              </form>
            )}
          </>
        )}
      </section>
    </div>
  );
}
