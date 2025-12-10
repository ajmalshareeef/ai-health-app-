import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../app";
import { API_BASE } from "../api";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const auth = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);

  const login = async () => {
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();

      if (res.ok) {
        auth.login({
          access_token: data.access_token,
          user: data.user,
        });

        navigate("/", { replace: true });
      } else {
        alert(data.detail || data.message || "Login failed");
      }
    } catch (e) {
      alert("Login error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 420, margin: "40px auto" }}>
      <h3>Login</h3>

      <input
        className="input"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <input
        className="input"
        placeholder="Password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={login} disabled={loading}>
          {loading ? "Signing in..." : "Login"}
        </button>
      </div>

      <div style={{ marginTop: 12 }} className="small">
        Don't have an account? <a href="/register">Register</a>
      </div>
    </div>
  );
}

