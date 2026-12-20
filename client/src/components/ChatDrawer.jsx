import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useChat } from "../context/ChatContext";
import ChatWorkspace from "./ChatWorkspace";
import Icon from "./icons";

export default function ChatDrawer() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    unreadTotal,
    drawerOpen,
    drawerMinimized,
    activeConversationId,
    setActiveConversationId,
    minimizeDrawer,
    closeDrawer,
  } = useChat();

  // Hide floating drawer when logged out or already on the full-page /chat view
  const onFullChatPage =
    location.pathname === "/chat" || location.pathname.startsWith("/chat/");
  if (!user || !drawerOpen || onFullChatPage) return null;

  if (drawerMinimized) {
    return (
      <button
        type="button"
        className="chat-minimized-bar"
        onClick={minimizeDrawer}
        aria-label="Expand chat"
      >
        <span className="chat-brand-dot" aria-hidden="true">r</span>
        <span className="chat-minimized-label">Chats</span>
        {unreadTotal > 0 && (
          <span className="chat-unread-pill">
            {unreadTotal > 99 ? "99+" : unreadTotal}
          </span>
        )}
        <Icon name="chevronUp" size={18} />
      </button>
    );
  }

  return (
    <div className="chat-drawer-wrap" role="complementary" aria-label="Chat window">
      <ChatWorkspace
        mode="drawer"
        conversationId={activeConversationId}
        onSelectConversation={setActiveConversationId}
        onPopOut={() => {
          const target = activeConversationId
            ? `/chat/${activeConversationId}`
            : "/chat";
          closeDrawer();
          navigate(target);
        }}
        onMinimize={minimizeDrawer}
        onClose={closeDrawer}
      />
    </div>
  );
}
