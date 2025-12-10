import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../app";
import { API_BASE } from "../api";

export default function DoctorChat() {
  const auth = useAuth();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const send = async () => {
    if (!input.trim()) return;

    const text = input.trim();

    // Add user message
    setMessages((m) => [...m, { from: "user", text }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/doctor_chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + auth.token,
        },
        body: JSON.stringify({ message: text }),
      });

      const data = await res.json();

      setMessages((m) => [
        ...m,
        { from: "doctor", text: data.reply || "No reply" },
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        { from: "doctor", text: "Server error." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clear = () => setMessages([]);

  return (
    <div className="card">
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h3>💬 Doctor Chat</h3>
        <Link to="/">🏠 Home</Link>
      </div>

      {/* Chat Area */}
      <div style={{ marginTop: 12 }}>
        <div
          style={{
            maxHeight: 360,
            overflowY: "auto",
            padding: 8,
            border: "1px solid #f1f3f5",
            borderRadius: 8,
          }}
        >
          {messages.length === 0 && (
            <div className="small">
              No messages yet — start a conversation
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700 }}>
                {m.from === "user" ? "You" : "Doctor"}
              </div>

              <div
                style={{
                  background: m.from === "user" ? "#e6f7ff" : "#f0fff1",
                  padding: 8,
                  borderRadius: 8,
                  marginTop: 6,
                }}
              >
                {m.text}
              </div>
            </div>
          ))}
        </div>

        {/* Input Section */}
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <input
            className="input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask something..."
          />

          <button className="btn" onClick={send}>
            {loading ? "..." : "Send"}
          </button>

          <button className="btn secondary" onClick={clear}>
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}

