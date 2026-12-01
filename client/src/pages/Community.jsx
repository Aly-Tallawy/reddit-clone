import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";
import "../styles/Community.css";
import PostFeed from "../components/PostFeed";

export default function Community() {
  const { name } = useParams(); // the name in the address, r/<name>
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null); // what the server sent back
  const [status, setStatus] = useState("loading"); // loading, ready, missing, error
  const [busy, setBusy] = useState(false); // true while join or leave runs
  const [actionError, setActionError] = useState("");

  // Runs once when the page opens, and again if the name in the address changes.
  useEffect(() => {
    let active = true; // guard: ignore a late answer after leaving the page
    setStatus("loading");

    api(`/communities/${encodeURIComponent(name)}`)
      .then((result) => {
        if (!active) return;
        setData(result);
        setStatus("ready");
      })
      .catch((err) => {
        if (!active) return;
        setStatus(err.status === 404 ? "missing" : "error");
      });

    return () => {
      active = false;
    };
  }, [name]);

  const toggleMembership = async () => {
    if (!user) return navigate("/login"); // visitors must log in first

    setBusy(true);
    setActionError("");
    const action = data.isMember ? "leave" : "join";

    try {
      const result = await api(
        `/communities/${encodeURIComponent(name)}/${action}`,
        { method: "POST" },
      );
      // The server sends back the community with the new member count.
      setData({ ...data, community: result.community, isMember: result.isMember });
    } catch (err) {
      setActionError(err.message);
    }
    setBusy(false);
  };

  if (status === "loading") return <p className="muted">Loading...</p>;
  if (status === "missing") return <p>There is no community called r/{name}.</p>;
  if (status === "error")
    return <p className="error">Something went wrong. Please refresh the page.</p>;

  const { community, moderator, isMember, isModerator } = data;

  return (
    <div className="community">
      <div className="c-banner" />

      <header className="c-head">
        <div className="c-icon">{community.name[0].toUpperCase()}</div>
        <h1>r/{community.name}</h1>

        {isModerator ? (
          <span className="c-mod-badge">You moderate this community</span>
        ) : (
          <button
            className="c-join"
            onClick={toggleMembership}
            disabled={busy}
            title={isMember ? "Click to leave" : "Click to join"}
          >
            {busy ? "..." : isMember ? "Joined" : "Join"}
          </button>
        )}
      </header>

      {actionError && <p className="error c-action-error">{actionError}</p>}

      <div className="c-body">
        <section className="c-posts">
         <PostFeed community={community.name} canModerate={isModerator} />
        </section>

        <aside className="c-about">
          <h2>About r/{community.name}</h2>
          {community.description && <p>{community.description}</p>}

          <dl>
            <div>
              <dt>Members</dt>
              <dd>{community.memberCount}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{new Date(community.createdAt).toLocaleDateString()}</dd>
            </div>
            <div>
              <dt>Moderator</dt>
              <dd>{moderator ? `u/${moderator}` : "unknown"}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}