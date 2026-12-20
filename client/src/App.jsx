import { Route, Routes } from "react-router-dom";
import { RequireAuth } from "./context/AuthContext";
import Header from "./components/Header";
import ChatDrawer from "./components/ChatDrawer";
import Layout, { PlainLayout } from "./components/Layout";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Profile from "./pages/Profile";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import CreatePost from "./pages/CreatePost";
import CreateCommunity from "./pages/CreateCommunity";
import Community from "./pages/Community";
import Post from "./pages/Post";
import Search from "./pages/Search";
import Game from "./pages/Game";
import Chat from "./pages/Chat";

export default function App() {
  return (
    <>
      <Header />
      <Routes>
        {/* Pages with the sidebar */}
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/submit" element={<RequireAuth><CreatePost /></RequireAuth>} />
          <Route path="/u/:username" element={<Profile />} />
          <Route path="/post/:id" element={<Post />} />
          <Route path="/search" element={<Search />} />
          <Route path="/chat" element={<RequireAuth><Chat /></RequireAuth>} />
          <Route path="/chat/:conversationId" element={<RequireAuth><Chat /></RequireAuth>} />
          <Route path="/games/:id" element={<Game />} />
          <Route
            path="/communities/new"
            element={
              <RequireAuth>
                <CreateCommunity />
              </RequireAuth>
            }
          />
          <Route path="/r/:name" element={<Community />} />
          <Route path="*" element={<p>Page not found</p>} />
        </Route>

        {/* Full-screen pages without the sidebar */}
        <Route element={<PlainLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
        </Route>
      </Routes>
      <ChatDrawer />
    </>
  );
}
