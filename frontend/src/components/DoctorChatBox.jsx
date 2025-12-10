import React, { useState } from "react";
import { useAuth } from "../app";
import { API_BASE } from "../api";

export default function DoctorChatBox() {
  const auth = useAuth();

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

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
        { from: "doctor", text: "Server error. Try again." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearChat = () => setMessages([]);

  return (
    <>
      {/* Floating Chat Trigger Button */}
      {!open && (
        <button className="chat-trigger" onClick={() => setOpen(true)}>
          💬
        </button>
      )}

      {/* Chatbox */}
      {open && (
        <div className="chatbox">
          {/* Header */}
          <div className="head">
            <div
              style={{
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 6,
              }}
            >
              💬 Doctor Chat
            </div>

            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={clearChat}
                style={{
                  border: "none",
                  background: "#e5e7eb",
                  padding: "4px 8px",
                  borderRadius: 6,
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                Clear
              </button>

              <button
                onClick={() => setOpen(false)}
                style={{
                  border: "none",
                  background: "#ef4444",
                  color: "#fff",
                  padding: "4px 8px",
                  borderRadius: 6,
                  cursor: "pointer",
                  fontSize: 12,
                }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="messages">
            {messages.length === 0 && (
              <div className="small">No messages yet. Ask a quick question.</div>
            )}

            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.from === "user" ? "user" : "doctor"}`}>
                <b style={{ fontSize: 12 }}>{m.from === "user" ? "You" : "Doctor"}</b>
                <div style={{ marginTop: 6 }}>{m.text}</div>
              </div>
            ))}
          </div>

          {/* Input Box */}
          <div className="compose">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a message..."
            />
            <button onClick={send} disabled={loading}>
              {loading ? "..." : "Send"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

