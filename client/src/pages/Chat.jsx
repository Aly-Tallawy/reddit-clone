import { useNavigate, useParams } from "react-router-dom";
import ChatWorkspace from "../components/ChatWorkspace";

export default function Chat() {
  const { conversationId } = useParams();
  const navigate = useNavigate();

  return (
    <ChatWorkspace
      mode="page"
      conversationId={conversationId || null}
      onSelectConversation={(id) => navigate(id ? `/chat/${id}` : "/chat")}
    />
  );
}
