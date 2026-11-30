import { Route, Routes } from 'react-router-dom';
import Header from './components/Header';
import Login from './pages/Login';
import Register from './pages/Register';
import Profile from './pages/Profile';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
<<<<<<< HEAD
import Home from './pages/Home';
import CreatePost from './pages/CreatePost';
import { RequireAuth } from './context/AuthContext';
=======
import Post from './pages/Post';
>>>>>>> origin/feature/comments

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/submit" element={<RequireAuth><CreatePost /></RequireAuth>} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/u/:username" element={<Profile />} />
          <Route path="/post/:id" element={<Post />} />

          {/* Add routes as members finish their pages, e.g.:
              <Route path="/submit" element={<RequireAuth><CreatePost /></RequireAuth>} />
              <Route path="/r/:name" element={<Community />} />
              <Route path="/post/:id" element={<Post />} />
              <Route path="/search" element={<Search />} /> */}

          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="*" element={<p>Page not found</p>} />
        </Routes>
      </main>
    </>
  );
}