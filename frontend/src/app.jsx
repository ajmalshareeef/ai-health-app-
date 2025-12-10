import React, {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate,
} from "react-router-dom";

import Home from "./pages/Home";
import MlPredict from "./pages/MlPredict";
import DoctorChat from "./pages/DoctorChat";
import Radiology from "./pages/Radiology";
import OcrExtract from "./pages/OcrExtract";

import DoctorChatBox from "./components/DoctorChatBox";

import Login from "./pages/Login";
import Register from "./pages/Register";

import { API_BASE } from "./api";

/* --------------------------
   🔐 AUTH CONTEXT
--------------------------- */

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const r = localStorage.getItem("auth_user");
      return r ? JSON.parse(r) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() =>
    localStorage.getItem("token")
  );

  // Persist user
  useEffect(() => {
    if (user)
      localStorage.setItem("auth_user", JSON.stringify(user));
    else localStorage.removeItem("auth_user");
  }, [user]);

  // Persist token
  useEffect(() => {
    if (token) localStorage.setItem("token", token);
    else localStorage.removeItem("token");
  }, [token]);

  const login = ({ access_token, user }) => {
    setToken(access_token);
    setUser(user);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("auth_user");
    window.location.href = "/login";
  };

  return (
    <AuthContext.Provider
      value={{ user, token, login, logout, apiBase: API_BASE }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/* --------------------------
   🔐 PROTECTED ROUTE
--------------------------- */

function ProtectedRoute({ children }) {
  const auth = useAuth();
  if (!auth || !auth.token)
    return <Navigate to="/login" replace />;
  return children;
}

/* --------------------------
   🏠 SHELL LAYOUT
--------------------------- */

function Shell({ children }) {
  const auth = useAuth();

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">🩺 AI Health</div>

        <nav className="nav">
          <Link to="/">Home</Link>
          <Link to="/ml">ML Predict</Link>
          <Link to="/radiology">Radiology</Link>
          <Link to="/ocr">OCR</Link>
          <Link to="/chat">Doctor Chat</Link>

          {!auth.token ? (
            <>
              <Link to="/login">Login</Link>
              <Link to="/register">Register</Link>
            </>
          ) : (
            <>
              <span
                style={{
                  marginLeft: 12,
                  color: "#6b7280",
                  fontWeight: 700,
                }}
              >
                {auth.user?.name ?? auth.user?.email}
              </span>

              <button
                onClick={auth.logout}
                style={{
                  marginLeft: 12,
                  padding: "6px 10px",
                  borderRadius: 8,
                  border: "none",
                  background: "#ef4444",
                  color: "#fff",
                  cursor: "pointer",
                }}
              >
                Logout
              </button>
            </>
          )}
        </nav>
      </header>

      <main className="content">{children}</main>

      {/* Floating chat widget */}
      <DoctorChatBox />
    </div>
  );
}

/* --------------------------
   🚀 MAIN APP
--------------------------- */

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Shell>
          <Routes>
            {/* Public */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />

            {/* Protected */}
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <Home />
                </ProtectedRoute>
              }
            />

            <Route
              path="/ml"
              element={
                <ProtectedRoute>
                  <MlPredict />
                </ProtectedRoute>
              }
            />

            <Route
              path="/radiology"
              element={
                <ProtectedRoute>
                  <Radiology />
                </ProtectedRoute>
              }
            />

            <Route
              path="/ocr"
              element={
                <ProtectedRoute>
                  <OcrExtract />
                </ProtectedRoute>
              }
            />

            <Route
              path="/chat"
              element={
                <ProtectedRoute>
                  <DoctorChat />
                </ProtectedRoute>
              }
            />

            {/* Fallback */}
            <Route
              path="*"
              element={<Navigate to="/" replace />}
            />
          </Routes>
        </Shell>
      </AuthProvider>
    </BrowserRouter>
  );
}

