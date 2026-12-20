import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, BASE_URL } from "../api";
import { useAuth } from "./AuthContext";

const ChatContext = createContext({
  unreadTotal: 0,
  refreshUnread: () => {},
  subscribe: () => () => {},
  drawerOpen: false,
  drawerMinimized: false,
  activeConversationId: null,
  setActiveConversationId: () => {},
  openChat: () => {},
  openChatWithUser: async () => null,
  toggleDrawer: () => {},
  minimizeDrawer: () => {},
  closeDrawer: () => {},
});

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMinimized, setDrawerMinimized] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const listenersRef = useRef(new Set());

  const refreshUnread = useCallback(() => {
    if (!localStorage.getItem("token")) {
      setUnreadTotal(0);
      return;
    }
    api("/chat/unread")
      .then((data) => setUnreadTotal(data.unreadTotal ?? 0))
      .catch(() => {});
  }, []);

  const subscribe = useCallback((fn) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  const openChat = useCallback((conversationId = null) => {
    if (conversationId) setActiveConversationId(conversationId);
    setDrawerOpen(true);
    setDrawerMinimized(false);
  }, []);

  const openChatWithUser = useCallback(async (username) => {
    const res = await api("/chat/conversations", {
      method: "POST",
      body: { username },
    });
    const conv = res.conversation;
    setActiveConversationId(conv._id);
    setDrawerOpen(true);
    setDrawerMinimized(false);
    return conv;
  }, []);

  const toggleDrawer = useCallback(() => {
    setDrawerOpen((wasOpen) => {
      if (!wasOpen) {
        setDrawerMinimized(false);
        return true;
      }
      if (drawerMinimized) {
        setDrawerMinimized(false);
        return true;
      }
      return false;
    });
  }, [drawerMinimized]);

  const minimizeDrawer = useCallback(() => {
    setDrawerMinimized((m) => !m);
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    setDrawerMinimized(false);
  }, []);

  useEffect(() => {
    if (!user?._id) {
      setUnreadTotal(0);
      setDrawerOpen(false);
      setDrawerMinimized(false);
      setActiveConversationId(null);
      return;
    }

    refreshUnread();

    let stopped = false;
    let retryTimer = null;
    let controller = null;
    let backoffMs = 1000;

    const emit = (type, payload) => {
      for (const fn of listenersRef.current) {
        try {
          fn(type, payload);
        } catch {
          // Isolate listener errors.
        }
      }
    };

    const connect = async () => {
      const token = localStorage.getItem("token");
      if (!token || stopped) return;

      controller = new AbortController();
      try {
        const res = await fetch(`${BASE_URL}/chat/stream`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        });

        if (res.status === 401 || res.status === 403) return;
        if (!res.ok || !res.body) throw new Error(`Stream failed (${res.status})`);

        backoffMs = 1000;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");

          let sepIdx;
          while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
            const rawBlock = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            if (!rawBlock.trim() || rawBlock.startsWith(":")) continue;

            let eventType = "message";
            const dataLines = [];
            for (const line of rawBlock.split("\n")) {
              if (line.startsWith("event:")) eventType = line.slice(6).trim();
              else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
            }
            if (dataLines.length === 0) continue;

            try {
              const payload = JSON.parse(dataLines.join("\n"));
              emit(eventType, payload);
              if (
                eventType === "message" &&
                String(payload.message?.sender?._id ?? payload.message?.sender) !==
                  String(user._id)
              ) {
                refreshUnread();
              } else if (
                eventType === "read" &&
                String(payload.userId) === String(user._id)
              ) {
                refreshUnread();
              }
            } catch {
              // Ignore malformed event frames.
            }
          }
        }
      } catch {
        // Network drop or abort handled below.
      }

      if (!stopped) {
        retryTimer = setTimeout(connect, backoffMs);
        backoffMs = Math.min(backoffMs * 2, 10000);
      }
    };

    connect();

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [user?._id, refreshUnread]);

  return (
    <ChatContext.Provider
      value={{
        unreadTotal,
        refreshUnread,
        subscribe,
        drawerOpen,
        drawerMinimized,
        activeConversationId,
        setActiveConversationId,
        openChat,
        openChatWithUser,
        toggleDrawer,
        minimizeDrawer,
        closeDrawer,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  return useContext(ChatContext);
}
