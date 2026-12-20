import PostFeed from "../components/PostFeed";
import RecentPosts from "../components/RecentPosts";
import AskCommunity from "../components/AskCommunity";

export default function Home() {
  return (
    <div className="home-page page-grid">
      <PostFeed />
      <aside className="rail" aria-label="More">
        <AskCommunity />
        <RecentPosts />
        <p className="rail-footer">reddit-clone © 2026. A student project.</p>
      </aside>
    </div>
  );
}
