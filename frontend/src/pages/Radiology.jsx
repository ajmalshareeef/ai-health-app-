// Radiology.jsx — Fully Clean + Corrected

import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../app";
import { API_BASE } from "../api";

const ProbabilityBars = ({ probs }) => {
  if (!probs) return null;

  const entries = Object.entries(probs).sort((a, b) => b[1] - a[1]);

  return (
    <div>
      {entries.map(([k, v]) => {
        const pct = Math.round(Number(v) * 100);

        return (
          <div key={k} style={{ marginBottom: 10 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
              }}
            >
              <div style={{ textTransform: "capitalize", maxWidth: 700 }}>
                {k}
              </div>
              <div style={{ minWidth: 60, textAlign: "right" }}>
                {(v * 100).toFixed(1)}%
              </div>
            </div>

            <div
              style={{
                background: "#eee",
                height: 12,
                borderRadius: 8,
                marginTop: 6,
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: "100%",
                  borderRadius: 8,
                  background: "#4caf50",
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default function Radiology() {
  const auth = useAuth();

  const [dataset, setDataset] = useState("pneumoniamnist");
  const [fileRaw, setFileRaw] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const [interpretation, setInterpretation] = useState(null);
  const [interpretLoading, setInterpretLoading] = useState(false);

  const onSelected = (file) => {
    setFileRaw(file);
    setPreview(URL.createObjectURL(file));
    setResult(null);
    setInterpretation(null);
  };

  const clearAll = () => {
    setFileRaw(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setResult(null);
    setInterpretation(null);
    setLoading(false);
    setInterpretLoading(false);
  };

  const handlePredict = async () => {
    if (!fileRaw) return alert("Select an image first.");

    setLoading(true);
    setResult(null);
    setInterpretation(null);

    try {
      const fd = new FormData();
      fd.append("file", fileRaw);
      fd.append("dataset", dataset);

      const res = await fetch(`${API_BASE}/radiology_predict`, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + auth.token,
        },
        body: fd,
      });

      if (!res.ok) throw new Error(await res.text());

      const data = await res.json();
      setResult(data);
      generateInterpretation(data);
    } catch (e) {
      alert("Radiology prediction failed: " + e.message);
    }

    setLoading(false);
  };

  const generateInterpretation = async (radResult = null) => {
    const r = radResult || result;
    if (!r) return;

    setInterpretLoading(true);
    setInterpretation(null);

    const probsText = Object.entries(r.probabilities || {})
      .map(([k, v]) => `${k}: ${(v * 100).toFixed(2)}%`)
      .join("; ");

    const prompt = [
      "You are an experienced radiologist. Provide a short, clear report with three sections:",
      "1) Brief interpretation describing the predicted label and confidence.",
      "2) Clinical significance or likely causes (2-3 short bullet points).",
      "3) Suggested next steps / recommended follow-up (2-3 short bullet points).",
      "",
      `Dataset: ${r.dataset}`,
      `Predicted label: ${r.predicted_label}`,
      `Probabilities: ${probsText}`,
      `Validation accuracy (model): ${r.val_accuracy ?? "N/A"}`,
      `Trained at: ${r.trained_at ?? "N/A"}`,
      "",
      "Keep language concise and suitable for a clinician. Use bullets for points.",
    ].join("\n");

    try {
      const res = await fetch(`${API_BASE}/doctor_chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + auth.token,
        },
        body: JSON.stringify({ message: prompt }),
      });

      const body = await res.json();
      setInterpretation(body.reply || "No interpretation available.");
    } catch (e) {
      setInterpretation("Interpretation failed: " + e.message);
    }

    setInterpretLoading(false);
  };

  const handleExportPDF = async () => {
    if (!result) return alert("No radiology result to export.");

    const fd = new FormData();
    fd.append(
      "radiology_result",
      JSON.stringify({
        ...result,
        interpretation: interpretation || null,
      })
    );

    if (fileRaw instanceof File) fd.append("radiology_image", fileRaw);

    const res = await fetch(`${API_BASE}/export_pdf`, {
      method: "POST",
      headers: { Authorization: "Bearer " + auth.token },
      body: fd,
    });

    if (!res.ok) return alert("Export failed: " + (await res.text()));

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "radiology_report.pdf";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card" style={{ maxWidth: 760, margin: "0 auto" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h3>🩻 Radiology Analyzer</h3>
        <Link to="/" className="small">🏠 Home</Link>
      </div>

      {/* Controls */}
      <div
        style={{
          marginTop: 12,
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <label className="small">Dataset:</label>

        <select
          className="input"
          value={dataset}
          onChange={(e) => setDataset(e.target.value)}
          style={{ width: 220 }}
        >
          <option value="pneumoniamnist">pneumoniamnist</option>
          <option value="bloodmnist">bloodmnist</option>
          <option value="retinamnist">retinamnist</option>
          <option value="dermamnist">dermamnist</option>
        </select>

        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            if (!e.target.files[0]) return;
            onSelected(e.target.files[0]);
          }}
        />

        <button className="btn" onClick={handlePredict}>
          {loading ? "Predicting..." : "Predict"}
        </button>

        <button className="btn secondary" onClick={clearAll}>
          Clear
        </button>

        {result && (
          <button
            className="btn"
            style={{ marginLeft: "auto", background: "#2563eb" }}
            onClick={handleExportPDF}
          >
            📄 Export PDF
          </button>
        )}
      </div>

      {/* Image Preview */}
      {preview && (
        <div style={{ marginTop: 16 }}>
          <img
            src={preview}
            alt="preview"
            style={{
              width: 120,
              height: 120,
              objectFit: "cover",
              borderRadius: 8,
              border: "1px solid #eee",
            }}
          />
        </div>
      )}

      {/* Prediction Result */}
      {result && (
        <div style={{ marginTop: 18 }}>
          <h4>Result</h4>

          <p>
            <b>Dataset:</b> {result.dataset}
          </p>

          <p>
            <b>Predicted:</b>{" "}
            <span style={{ textTransform: "capitalize" }}>
              {result.predicted_label}
            </span>
          </p>

          <div style={{ marginTop: 10 }}>
            <ProbabilityBars probs={result.probabilities} />
          </div>

          {/* Interpretation Button */}
          <button
            className="btn"
            style={{ marginTop: 16 }}
            onClick={() => generateInterpretation()}
          >
            {interpretLoading ? "Generating..." : "🧠 Generate Interpretation"}
          </button>
        </div>
      )}

      {/* Interpretation Section */}
      {interpretation && (
        <div className="card" style={{ marginTop: 20 }}>
          <h4>AI Interpretation</h4>
          <pre
            style={{
              background: "#f7f7f7",
              padding: 12,
              whiteSpace: "pre-wrap",
              borderRadius: 8,
            }}
          >
            {interpretation}
          </pre>
        </div>
      )}
    </div>
  );
}

