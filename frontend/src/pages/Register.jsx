import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../app";
import { API_BASE } from "../api";

export default function Register() {
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
  });

  const navigate = useNavigate();
  const auth = useAuth();
  const [loading, setLoading] = useState(false);

  const register = async () => {
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (res.ok) {
        // Auto-login after successful registration
        const loginRes = await fetch(`${API_BASE}/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: form.email,
            password: form.password,
          }),
        });

        if (loginRes.ok) {
          const loginData = await loginRes.json();

          auth.login({
            access_token: loginData.access_token,
            user: loginData.user,
          });

          navigate("/", { replace: true });
        } else {
          alert("Registered successfully. Please login.");
          navigate("/login");
        }
      } else {
        alert(data.detail || "Registration failed");
      }
    } catch (e) {
      alert("Registration error: " + e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ maxWidth: 420, margin: "40px auto" }}>
      <h3>Create Account</h3>

      <input
        className="input"
        placeholder="Name"
        value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
      />

      <input
        className="input"
        placeholder="Email"
        value={form.email}
        onChange={(e) => setForm({ ...form, email: e.target.value })}
      />

      <input
        className="input"
        type="password"
        placeholder="Password"
        value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })}
      />

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={register} disabled={loading}>
          {loading ? "Creating..." : "Register"}
        </button>
      </div>
    </div>
  );
}

