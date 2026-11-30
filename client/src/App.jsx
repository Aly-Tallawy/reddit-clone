import { Route, Routes } from 'react-router-dom';
import Header from './components/Header';
import Layout, { PlainLayout } from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Home from './pages/Home';
import CreatePost from './pages/CreatePost';
import Post from './pages/Post';
import Search from './pages/Search';
import { RequireAuth } from './context/AuthContext';

export default function App() {
  return (
    <>
      <Header />
      <Routes>
        {/* Pages with the sidebar. Add new member pages HERE, e.g.:
            <Route path="/r/:name" element={<Community />} /> */}
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/submit" element={<RequireAuth><CreatePost /></RequireAuth>} />
          <Route path="/u/:username" element={<Profile />} />
          <Route path="/post/:id" element={<Post />} />
          <Route path="/search" element={<Search />} />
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
    </>
  );
}