// MlPredict.jsx — Fully Clean + Corrected

import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../app";
import { API_BASE } from "../api";

export default function MlPredict() {
  const auth = useAuth();

  const [form, setForm] = useState({
    age: "",
    gender: "0",
    glucose: "",
    bmi: "",
    systolic_bp: "",
    diastolic_bp: "",
    cholesterol: "",
    creatinine: "",
  });

  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const updateField = (k, v) => setForm((p) => ({ ...p, [k]: v }));

  const handleDetect = async () => {
    setLoading(true);
    setResult(null);

    try {
      const payload = {
        age: Number(form.age || 40),
        gender: Number(form.gender || 0),
        glucose: Number(form.glucose || 0),
        bmi: Number(form.bmi || 0),
        systolic_bp: Number(form.systolic_bp || 0),
        diastolic_bp: Number(form.diastolic_bp || 0),
        cholesterol: Number(form.cholesterol || 0),
        creatinine: Number(form.creatinine || 0),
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
      setResult({ ...data, input_values: payload });

    } catch (e) {
      alert("Prediction failed: " + e.message);
    }

    setLoading(false);
  };

  const handleClear = () => {
    setForm({
      age: "",
      gender: "0",
      glucose: "",
      bmi: "",
      systolic_bp: "",
      diastolic_bp: "",
      cholesterol: "",
      creatinine: "",
    });
    setResult(null);
  };

  const handleExportPDF = async () => {
    if (!result) return alert("No prediction available to export.");

    const fd = new FormData();
    fd.append("report", JSON.stringify(result));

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
    a.download = "ml_prediction_report.pdf";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3>🤖 ML Prediction + LLM</h3>
          <Link to="/" className="small">
            🏠 Home
          </Link>
        </div>

        {/* Input Fields */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
            marginTop: 12,
          }}
        >
          <input
            className="input"
            placeholder="Age"
            value={form.age}
            onChange={(e) => updateField("age", e.target.value)}
          />

          <select
            className="input"
            value={form.gender}
            onChange={(e) => updateField("gender", e.target.value)}
          >
            <option value="0">Female</option>
            <option value="1">Male</option>
          </select>

          <input
            className="input"
            placeholder="Glucose"
            value={form.glucose}
            onChange={(e) => updateField("glucose", e.target.value)}
          />
          <input
            className="input"
            placeholder="BMI"
            value={form.bmi}
            onChange={(e) => updateField("bmi", e.target.value)}
          />

          <input
            className="input"
            placeholder="Systolic BP"
            value={form.systolic_bp}
            onChange={(e) => updateField("systolic_bp", e.target.value)}
          />
          <input
            className="input"
            placeholder="Diastolic BP"
            value={form.diastolic_bp}
            onChange={(e) => updateField("diastolic_bp", e.target.value)}
          />

          <input
            className="input"
            placeholder="Cholesterol"
            value={form.cholesterol}
            onChange={(e) => updateField("cholesterol", e.target.value)}
          />
          <input
            className="input"
            placeholder="Creatinine"
            value={form.creatinine}
            onChange={(e) => updateField("creatinine", e.target.value)}
          />
        </div>

        {/* Buttons */}
        <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
          <button className="btn" onClick={handleDetect}>
            {loading ? "Detecting..." : "🔍 Auto Detect"}
          </button>

          <button className="btn secondary" onClick={handleClear}>
            Clear
          </button>

          {result && (
            <button
              className="btn"
              style={{ background: "#2563eb" }}
              onClick={handleExportPDF}
            >
              📄 Export PDF
            </button>
          )}
        </div>
      </div>

      {/* Result Section */}
      {result && (
        <div className="card" style={{ marginTop: 20 }}>
          <h3>🧾 Prediction Result</h3>
          <p>
            <b>Disease:</b> {result.disease_type}
          </p>
          <p>
            <b>Risk:</b> {result.risk_label}
          </p>
          <p>
            <b>Score:</b> {result.risk_score}
          </p>

          <hr style={{ margin: "20px 0" }} />

          {result.symptoms && (
            <>
              <h4>Symptoms</h4>
              <ul>{result.symptoms.map((s, i) => <li key={i}>{s}</li>)}</ul>
            </>
          )}

          {result.recommendations && (
            <>
              <h4>Recommendations</h4>
              <ul>{result.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </>
          )}

          {result.diet_plan && (
            <>
              <h4>Diet Plan</h4>
              <ul>{result.diet_plan.map((d, i) => <li key={i}>{d}</li>)}</ul>
            </>
          )}

          {result.exercise_plan && (
            <>
              <h4>Exercise Plan</h4>
              <ul>{result.exercise_plan.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </>
          )}

          {result.sleep_tips && (
            <>
              <h4>Sleep Tips</h4>
              <ul>{result.sleep_tips.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </>
          )}

          {result.reminders && (
            <>
              <h4>Reminders</h4>
              <ul>{result.reminders.map((t, i) => <li key={i}>{t}</li>)}</ul>
            </>
          )}

          {result.doctor_suggestions && result.doctor_suggestions.length > 0 && (
            <>
              <h4>Suggested Doctors</h4>
              <ul>{result.doctor_suggestions.map((d, i) => <li key={i}>{d}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

