// OcrExtract.jsx — Fully Clean + Corrected

import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../app";
import { API_BASE } from "../api";

export default function OcrExtract() {
  const auth = useAuth();

  const [fileRaw, setFileRaw] = useState(null);
  const [ocrResult, setOcrResult] = useState(null);
  const [edited, setEdited] = useState({});
  const [loading, setLoading] = useState(false);
  const [predictLoading, setPredictLoading] = useState(false);
  const [predictResult, setPredictResult] = useState(null);

  const onSelected = (file) => {
    setFileRaw(file);
    setOcrResult(null);
    setEdited({});
    setPredictResult(null);
  };

  const clearAll = () => {
    setFileRaw(null);
    setOcrResult(null);
    setEdited({});
    setPredictResult(null);
    setLoading(false);
    setPredictLoading(false);
  };

  const handleExtract = async () => {
    if (!fileRaw) return alert("Select a file first.");

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", fileRaw);

      const res = await fetch(`${API_BASE}/ocr_extract`, {
        method: "POST",
        headers: { Authorization: "Bearer " + auth.token },
        body: fd,
      });

      if (!res.ok) throw new Error(await res.text());

      const data = await res.json();
      setOcrResult(data);

      const structured = data.extracted_values || {};
      const simple = data.extracted_values_simple || {};

      const init = {};
      const keys = new Set([
        ...Object.keys(structured),
        ...Object.keys(simple),
        "glucose",
        "cholesterol",
        "creatinine",
        "bmi",
        "systolic_bp",
        "diastolic_bp",
      ]);

      keys.forEach((k) => {
        if (structured[k] && structured[k].value) init[k] = structured[k].value;
        else if (simple[k]) init[k] = simple[k];
        else init[k] = "";
      });

      setEdited(init);
    } catch (e) {
      alert("OCR failed: " + e.message);
    }

    setLoading(false);
  };

  const handlePredictFromOcr = async () => {
    if (!ocrResult) return alert("Extract OCR first.");

    setPredictLoading(true);

    try {
      const payload = {
        age: 40,
        gender: 0,
        glucose: Number(edited.glucose || 0),
        bmi: Number(edited.bmi || 0),
        systolic_bp: Number(edited.systolic_bp || 0),
        diastolic_bp: Number(edited.diastolic_bp || 0),
        cholesterol: Number(edited.cholesterol || 0),
        creatinine: Number(edited.creatinine || 0),
      };

      const res = await fetch(`${API_BASE}/predict_auto`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + auth.token,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(await res.text());

      const data = await res.json();

      setPredictResult({
        ...data,
        input_values: payload,
        ocr_extracted: ocrResult,
        extracted_values_simple: ocrResult.extracted_values_simple || {},
      });
    } catch (e) {
      alert("Prediction failed: " + e.message);
    }

    setPredictLoading(false);
  };

  const handleExportPDF = async () => {
    if (!predictResult) return alert("No OCR prediction available.");

    const fd = new FormData();
    fd.append("report", JSON.stringify(predictResult));
    fd.append("ocr_values", JSON.stringify(edited));

    if (fileRaw instanceof File) {
      fd.append("radiology_image", fileRaw);
    }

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
    a.download = "ocr_prediction_report.pdf";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="card">
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h3>📄 OCR Lab Report</h3>
        <Link to="/" className="small">🏠 Home</Link>
      </div>

      {/* File upload */}
      <div style={{ marginTop: 12, display: "flex", gap: 8, alignItems: "center" }}>
        <input
          type="file"
          accept="image/*,application/pdf"
          onChange={(e) => {
            if (!e.target.files[0]) return;
            onSelected(e.target.files[0]);
          }}
        />
        <button className="btn" onClick={handleExtract}>
          {loading ? "Extracting..." : "Extract"}
        </button>
        <button className="btn secondary" onClick={clearAll}>
          Clear
        </button>
      </div>

      {/* OCR Output */}
      {ocrResult && (
        <div style={{ marginTop: 20 }}>
          <h4>Extracted Text</h4>
          <pre
            style={{
              background: "#f7f7f7",
              padding: 10,
              maxHeight: 250,
              overflowY: "auto",
              borderRadius: 8,
            }}
          >
            {ocrResult.raw_text}
          </pre>

          {/* Editable Values */}
          <h4 style={{ marginTop: 20 }}>Values (editable)</h4>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {Object.entries(edited).map(([k, v]) => {
              const conf = ocrResult.extracted_values?.[k]?.confidence;

              return (
                <div
                  key={k}
                  style={{
                    padding: 6,
                    border: "1px solid #eee",
                    borderRadius: 6,
                  }}
                >
                  <div style={{ fontSize: 13, marginBottom: 4 }}>
                    <b>{k}</b> {conf != null ? ` — ${Math.round(conf * 100)}%` : ""}
                  </div>

                  <input
                    className="input"
                    value={v}
                    onChange={(e) =>
                      setEdited((p) => ({ ...p, [k]: e.target.value }))
                    }
                  />
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: 15 }}>
            <button className="btn" onClick={handlePredictFromOcr}>
              {predictLoading ? "Predicting..." : "🔍 Predict From OCR"}
            </button>
          </div>
        </div>
      )}

      {/* Prediction Result */}
      {predictResult && (
        <div className="card" style={{ marginTop: 25 }}>
          <h3>🧾 Prediction from OCR</h3>

          <p><b>Disease:</b> {predictResult.disease_type}</p>
          <p><b>Risk:</b> {predictResult.risk_label}</p>
          <p><b>Score:</b> {predictResult.risk_score}</p>

          <hr style={{ margin: "20px 0" }} />

          {predictResult.symptoms && (
            <>
              <h4>Symptoms</h4>
              <ul>{predictResult.symptoms.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </>
          )}

          {predictResult.recommendations && (
            <>
              <h4>Recommendations</h4>
              <ul>{predictResult.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </>
          )}

          {predictResult.diet_plan && (
            <>
              <h4>Diet Plan</h4>
              <ul>{predictResult.diet_plan.map((d, i) => <li key={i}>{d}</li>)}</ul>
            </>
          )}

          {predictResult.exercise_plan && (
            <>
              <h4>Exercise Plan</h4>
              <ul>{predictResult.exercise_plan.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </>
          )}

          {predictResult.sleep_tips && (
            <>
              <h4>Sleep Tips</h4>
              <ul>{predictResult.sleep_tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </>
          )}

          {predictResult.reminders && (
            <>
              <h4>Reminders</h4>
              <ul>{predictResult.reminders.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </>
          )}

          {predictResult.doctor_suggestions?.length > 0 && (
            <>
              <h4>Suggested Doctors</h4>
              <ul>{predictResult.doctor_suggestions.map((d, i) => <li key={i}>{d}</li>)}</ul>
            </>
          )}

          <button
            style={{ marginTop: 20, background: "#2563eb" }}
            className="btn"
            onClick={handleExportPDF}
          >
            📄 Export PDF
          </button>
        </div>
      )}
    </div>
  );
}

