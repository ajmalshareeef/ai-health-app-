import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../app";

export default function Home() {
  const auth = useAuth();

  return (
    <div className="grid">
      {/* Main Dashboard Card */}
      <div className="card">
        <h3>Welcome to AI Health</h3>

        <p className="small">
          Centralized dashboard for ML predictions, radiology analysis, OCR
          extraction and an always-available doctor chat.
        </p>

        <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
          <Link to="/ml">
            <button className="btn">🤖 ML Prediction</button>
          </Link>

          <Link to="/radiology">
            <button className="btn secondary">🩻 Radiology</button>
          </Link>
        </div>

        <div className="footer-note">
          Logged in as:{" "}
          <b>{auth.user?.name ?? auth.user?.email}</b>
        </div>
      </div>

      {/* Quick Access Card */}
      <div className="card">
        <h3>Quick Access</h3>

        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          <Link to="/ocr">
            <button className="btn secondary">📄 OCR Extract & Predict</button>
          </Link>

          <Link to="/chat">
            <button className="btn">💬 Full Doctor Chat</button>
          </Link>
        </div>

        <p className="small" style={{ marginTop: 12 }}>
          Modern card layout — clean, easy to expand.
        </p>
      </div>
    </div>
  );
}

