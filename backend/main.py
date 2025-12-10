# main.py — Backend (FastAPI) — Polished + JWT-protected endpoints (IST timestamps)
import os
import io
import json
import subprocess
import re
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List

from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import pandas as pd
import joblib
from PIL import Image
import pytesseract
from pytesseract import Output
from dotenv import load_dotenv
load_dotenv()

# ---------------- WINDOWS FIX: Tesseract path ----------------
# Update if installed elsewhere
pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

# ---------------- WINDOWS FIX: Poppler path -------------------
POPPLER_PATH = r"C:\poppler\Library\bin"

# pdf2image is optional (for PDF uploads)
try:
    from pdf2image import convert_from_bytes
    PDF2IMAGE_AVAILABLE = True
except Exception:
    PDF2IMAGE_AVAILABLE = False

# Torch + Vision
import torch
import torch.nn.functional as F
from torch import nn
from torchvision import transforms, models

# SQLAlchemy (DeclarativeBase modern API)
from sqlalchemy import create_engine, Integer, String, Float, DateTime, Text
from sqlalchemy.orm import sessionmaker, DeclarativeBase, mapped_column, Mapped

# PDF EXPORT (reportlab)
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image as RLImage, Table, TableStyle
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors

# AUTH
from passlib.context import CryptContext
from jose import jwt, JWTError

# Timezone (IST) helper
import pytz
IST = pytz.timezone("Asia/Kolkata")


def now_ist() -> datetime:
    """Return timezone-aware current time in IST."""
    return datetime.now(IST)


# ---------------- CONFIG ----------------
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./app.db")
MODEL_PATH = os.environ.get("MODEL_PATH", "./models/disease_classifier.joblib")
MODELS_DIR = os.environ.get("MODELS_DIR", "./models")
SECRET_KEY = os.getenv("SECRET_KEY") or "fallback-insecure-key"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", 60 * 24 * 7))  # default 7 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# ============================================================
#                       DATABASE BASE + MODELS (IST-aware)
# ============================================================
class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_ist)


class PredictionLog(Base):
    __tablename__ = "prediction_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    disease_type: Mapped[str] = mapped_column(String(50))
    input_values: Mapped[str] = mapped_column(Text)
    risk_label: Mapped[str] = mapped_column(String(50))
    risk_score: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now_ist)


engine = create_engine(DATABASE_URL, echo=False, future=True)
SessionLocal = sessionmaker(bind=engine, future=True, expire_on_commit=False)
Base.metadata.create_all(bind=engine)

# ============================================================
#                       FASTAPI APP + CORS
# ============================================================
app = FastAPI(title="AI Health Backend (IST timestamps)")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "✅ API running — Auto ML + Radiology + OCR + PDF Export (IST timestamps)"}


# ============================================================
#                       INPUT MODELS
# ============================================================
class PredictRequest(BaseModel):
    age: float
    gender: int
    glucose: float
    bmi: float
    systolic_bp: float
    diastolic_bp: float
    cholesterol: float
    creatinine: float


class ChatRequest(BaseModel):
    message: str


class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str


class LoginRequest(BaseModel):
    email: str
    password: str


# ============================================================
#                       HELPERS: AUTH, LLM, UTIL
# ============================================================
def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return pwd_context.verify(password, hashed)


def create_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    expire = now_ist() + (expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES))
    to_encode = {**data, "exp": expire}
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def decode_token(token: str) -> Optional[dict]:
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return None


def label_from_score(score: float) -> str:
    return "High" if score >= 0.66 else "Medium" if score >= 0.33 else "Low"


def llm(prompt: str, timeout: int = 90) -> str:
    try:
        r = subprocess.run(
            ["ollama", "run", "phi3", prompt],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=timeout
        )
        return (r.stdout or "").strip()
    except Exception:
        return ""


def safe_llm_list(prompt: str, n: int = 5) -> List[str]:
    txt = llm(prompt)
    if not txt:
        return []
    items = [x.strip(" -•\t\n\r") for x in txt.splitlines() if x.strip()]
    return items[:n]


def generate_symptoms(disease: str, inputs: dict) -> List[str]:
    return safe_llm_list(f"List 5 common symptoms of {disease}. Bullet points only.", 5)


def generate_recommendations(disease: str, risk: str) -> List[str]:
    return safe_llm_list(f"Give 3 short recommendations for {disease} with risk {risk}. Bullet format.", 3)


def generate_diet_plan(disease: str) -> List[str]:
    return safe_llm_list(f"Give 5 short diet plan points for {disease}. Bullet points only.", 5)


def generate_exercise_plan(disease: str) -> List[str]:
    return safe_llm_list(f"Give 5 exercise or meditation suggestions for {disease}. Bullet points only.", 5)


def get_doctor_suggestions(disease: str) -> List[str]:
    doctors = {
        "kidney": ["Dr. Vivek Nair — Nephrologist", "Dr. Aarthi Menon — Renal Specialist"],
        "heartdisease": ["Dr. Rajesh Kumar — Cardiologist", "Dr. Sneha Thomas — Heart Specialist"],
        "diabetes": ["Dr. Anjali Verma — Endocrinologist", "Dr. Rohit Kapoor — Diabetologist"],
    }
    return doctors.get(disease.lower(), [])


# ============================================================
#                       AUTH ROUTES
# ============================================================
@app.post("/register")
def register(req: RegisterRequest):
    with SessionLocal() as db:
        exists = db.query(User).filter(User.email == req.email).first()
        if exists:
            raise HTTPException(status_code=400, detail="Email already registered")
        user = User(name=req.name, email=req.email, password_hash=hash_password(req.password))
        db.add(user)
        db.commit()
        db.refresh(user)
        return {"message": "User registered successfully", "user": {"id": user.id, "email": user.email}}


@app.post("/login")
def login(req: LoginRequest):
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == req.email).first()
        if not user or not verify_password(req.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        token = create_token({"id": user.id, "email": user.email})
        return {"access_token": token, "token_type": "bearer",
                "user": {"id": user.id, "name": user.name, "email": user.email}}


def get_current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing or malformed Authorization header")
    token = authorization.split(" ", 1)[1].strip()
    decoded = decode_token(token)
    if not decoded:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    with SessionLocal() as db:
        user = db.query(User).filter(User.id == decoded.get("id")).first()
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user


@app.get("/profile")
def profile(current: User = Depends(get_current_user)):
    return {"id": current.id, "name": current.name, "email": current.email,
            "created_at": current.created_at.isoformat()}


# ============================================================
#                       PREDICT AUTO (PROTECTED)
# ============================================================
@app.post("/predict_auto")
def predict_auto(data: PredictRequest, current: User = Depends(get_current_user)):
    if not os.path.exists(MODEL_PATH):
        raise HTTPException(status_code=500, detail="Model not trained. Run train_auto.py first.")

    try:
        bundle = joblib.load(MODEL_PATH)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load model bundle: {e}")

    pipe = bundle.get("pipeline")
    feats = bundle.get("features")
    labels = bundle.get("labels")

    row = pd.DataFrame([data.dict()], columns=feats).fillna(0)
    probs = pipe.predict_proba(row)[0]

    best_index = int(probs.argmax())
    disease = labels[best_index]
    risk_score = float(probs[best_index])
    risk = label_from_score(risk_score)

    symptoms = generate_symptoms(disease, data.dict())
    recs = generate_recommendations(disease, risk)

    try:
        with SessionLocal() as s:
            log = PredictionLog(
                disease_type=disease,
                input_values=json.dumps(data.dict()),
                risk_label=risk,
                risk_score=risk_score,
            )
            s.add(log)
            s.commit()
    except Exception:
        pass

    return {
        "disease_type": disease,
        "risk_label": risk,
        "risk_score": round(risk_score, 4),
        "symptoms": symptoms,
        "recommendations": recs,
        "diet_plan": generate_diet_plan(disease),
        "exercise_plan": generate_exercise_plan(disease),
        "sleep_tips": [
            "Maintain a regular sleep schedule.",
            "Avoid screens 1 hour before bed.",
            "Keep room dark & cool.",
            "Stay hydrated but avoid heavy meals."
        ],
        "reminders": [
            "Drink water regularly.",
            "Take medicines on time.",
            "Monitor blood pressure.",
            "Record symptoms.",
            "Do monthly check-ups."
        ],
        "doctor_suggestions": get_doctor_suggestions(disease)
    }


# ============================================================
#                       DOCTOR CHAT (PROTECTED)
# ============================================================
@app.post("/doctor_chat")
def doctor_chat(body: ChatRequest, current: User = Depends(get_current_user)):
    reply = llm(f"You are a helpful doctor. Reply simply:\n{body.message}")
    return {"reply": reply or "Sorry, I couldn't generate a reply right now."}


# ============================================================
#               RADIOLOGY AI (PROTECTED)
# ============================================================
def load_radiology_meta(dataset: str):
    meta_path = os.path.join(MODELS_DIR, f"radiology_meta_{dataset}.joblib")
    if not os.path.exists(meta_path):
        raise HTTPException(status_code=400, detail=f"Meta file not found for {dataset}.")
    return joblib.load(meta_path)


def load_radiology_model(dataset: str, num_classes: int):
    model_path = os.path.join(MODELS_DIR, f"radiology_resnet18_{dataset}_cpu.pth")
    if not os.path.exists(model_path):
        raise HTTPException(status_code=400, detail=f"Model file not found for {dataset}.")

    model = models.resnet18(weights=None)
    model.fc = nn.Linear(model.fc.in_features, num_classes)
    state = torch.load(model_path, map_location="cpu")
    model.load_state_dict(state)
    model.eval()
    return model


radiology_tf = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.Grayscale(num_output_channels=3),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406],
                         [0.229, 0.224, 0.225])
])


@app.post("/radiology_predict")
async def radiology_predict(
    file: UploadFile = File(...),
    dataset: str = Form(...),
    current: User = Depends(get_current_user)
):
    allowed = {"pneumoniamnist", "bloodmnist", "retinamnist", "dermamnist"}
    if dataset not in allowed:
        raise HTTPException(status_code=400, detail=f"Dataset must be one of {allowed}")

    meta = load_radiology_meta(dataset)
    classes = meta.get("classes", [])
    model = load_radiology_model(dataset, len(classes))

    content = await file.read()
    image = Image.open(io.BytesIO(content)).convert("RGB")

    tensor = radiology_tf(image).unsqueeze(0)
    with torch.no_grad():
        logits = model(tensor)
        probs = F.softmax(logits, dim=1)[0].tolist()

    best = int(torch.argmax(logits))
    prob_map = {classes[i]: round(float(probs[i]), 4) for i in range(len(classes))}

    return {
        "dataset": dataset,
        "predicted_label": classes[best],
        "probabilities": prob_map,
        "val_accuracy": meta.get("val_acc"),
        "trained_at": meta.get("trained_at")
    }


# ============================================================
#               OCR EXTRACTION (with confidences) (PROTECTED)
# ============================================================
def extract_text(image: Image.Image) -> str:
    try:
        return pytesseract.image_to_string(image)
    except Exception:
        return ""


def extract_text_with_data(image: Image.Image) -> Dict[str, Any]:
    try:
        return pytesseract.image_to_data(image, output_type=Output.DICT)
    except Exception:
        return {"text": [], "conf": []}


def avg_confidence_for_token(data_dict: Dict[str, Any], token_str: str) -> Optional[float]:
    if not data_dict:
        return None
    confs = []
    texts = data_dict.get("text", [])
    conf = data_dict.get("conf", [])

    for t, c in zip(texts, conf):
        if not t:
            continue
        cleaned = re.sub(r"[^\d\.]", "", t)
        if cleaned == token_str:
            try:
                val = float(c)
                if val >= 0:
                    confs.append(val)
            except Exception:
                pass
    if not confs:
        return None
    return sum(confs) / len(confs) / 100.0


def parse_values_with_confidence_from_text(raw_text: str, data_dict: Dict[str, Any]) -> Dict[str, Any]:
    text = (raw_text or "").lower()
    patterns = {
        "glucose": r"glucose[^0-9\-\.]*?(\d+\.?\d*)",
        "cholesterol": r"cholesterol[^0-9\-\.]*?(\d+\.?\d*)",
        "creatinine": r"creatinine[^0-9\-\.]*?(\d+\.?\d*)",
        "bmi": r"\bbmi[^0-9\-\.]*?(\d+\.?\d*)",
        "systolic_bp": r"(systolic|sbp)[^\d\-\.]*?(\d{2,3})",
        "diastolic_bp": r"(diastolic|dbp)[^\d\-\.]*?(\d{2,3})",
        "bp_pair": r"(\d{2,3})\s*/\s*(\d{2,3})"
    }

    result = {}
    simple = {}

    m = re.search(patterns["bp_pair"], text)
    if m:
        s_val = re.sub(r"[^\d]", "", m.group(1))
        d_val = re.sub(r"[^\d]", "", m.group(2))
        result["systolic_bp"] = {"value": s_val, "confidence": avg_confidence_for_token(data_dict, s_val)}
        result["diastolic_bp"] = {"value": d_val, "confidence": avg_confidence_for_token(data_dict, d_val)}
        simple["systolic_bp"] = s_val
        simple["diastolic_bp"] = d_val

    for key, pattern in patterns.items():
        if key == "bp_pair":
            continue
        m = re.search(pattern, text, re.DOTALL)
        if m:
            groups = [g for g in m.groups() if g]
            num = None
            for g in reversed(groups):
                if re.search(r"\d", g):
                    num = re.sub(r"[^\d\.]", "", g)
                    break
            if num:
                result[key] = {"value": num, "confidence": avg_confidence_for_token(data_dict, num)}
                simple[key] = num

    return {"extracted_values": result, "simple": simple}


@app.post("/ocr_extract")
async def ocr_extract(
    file: UploadFile = File(...),
    current: User = Depends(get_current_user)
):
    content = await file.read()

    if file.filename.lower().endswith(".pdf"):
        if not PDF2IMAGE_AVAILABLE:
            raise HTTPException(status_code=500, detail="pdf2image not installed.")
        try:
            pages = convert_from_bytes(content, 200, poppler_path=POPPLER_PATH)  # WINDOWS FIX
            image = pages[0]
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to convert PDF: {e}")
    else:
        try:
            image = Image.open(io.BytesIO(content)).convert("RGB")
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid image: {e}")

    raw_text = extract_text(image)
    data_dict = extract_text_with_data(image)
    parsed = parse_values_with_confidence_from_text(raw_text, data_dict)

    return {
        "raw_text": raw_text,
        "extracted_values": parsed.get("extracted_values", {}),
        "extracted_values_simple": parsed.get("simple", {})
    }


# ============================================================
#                 EXPORT REPORT AS PDF (A4) - In-memory (PROTECTED)
# ============================================================
def _safe_get(d: dict, k: str, default="N/A"):
    v = d.get(k) if isinstance(d, dict) else None
    return default if v is None else v


@app.post("/export_pdf")
async def export_pdf(
    current: User = Depends(get_current_user),
    report: Optional[str] = Form(None),
    radiology_result: Optional[str] = Form(None),
    radiology_image: Optional[UploadFile] = File(None),
    chat_messages: Optional[str] = Form(None),
    ocr_values: Optional[str] = Form(None)
):
    report_data = {}
    if report:
        try:
            report_data = json.loads(report)
        except Exception:
            try: report_data = json.loads(report.replace("'", '"'))
            except Exception: report_data = {}

    rad_result_obj = None
    if radiology_result:
        try:
            rad_result_obj = json.loads(radiology_result)
        except Exception:
            try: rad_result_obj = json.loads(radiology_result.replace("'", '"'))
            except Exception: rad_result_obj = None

    if rad_result_obj and not report_data.get("radiology_result"):
        report_data["radiology_result"] = rad_result_obj

    chat_list = None
    if chat_messages:
        try: chat_list = json.loads(chat_messages)
        except Exception: chat_list = None

    edited_ocr = None
    if ocr_values:
        try: edited_ocr = json.loads(ocr_values)
        except Exception: edited_ocr = None

    is_radiology_only = False
    if report_data.get("radiology_result") and not any(k in report_data for k in ("disease_type", "risk_label", "symptoms", "recommendations")):
        is_radiology_only = True

    radiology_image_bytes = None
    if radiology_image:
        try:
            radiology_image_bytes = await radiology_image.read()
        except Exception:
            radiology_image_bytes = None

    buffer = io.BytesIO()
    styles = getSampleStyleSheet()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=30, leftMargin=30, topMargin=30, bottomMargin=30)
    story = []

    story.append(Paragraph("<b>AI Health Diagnostic Report</b>", styles["Title"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"Generated at: {now_ist().strftime('%Y-%m-%d %H:%M:%S %Z')}", styles["Normal"]))
    story.append(Spacer(1, 12))

    if is_radiology_only:
        rad = report_data.get("radiology_result") or {}
        story.append(Paragraph("<b>Radiology Result</b>", styles["Heading2"]))
        story.append(Spacer(1, 6))

        rows = [
            ["Dataset", _safe_get(rad, "dataset")],
            ["Predicted Label", _safe_get(rad, "predicted_label")],
        ]

        probs = rad.get("probabilities") or {}
        if probs:
            rows.append(["-- Probabilities --", ""])
            try:
                prob_items = sorted(probs.items(), key=lambda x: float(x[1]), reverse=True)
            except Exception:
                prob_items = list(probs.items())
            for k, v in prob_items:
                rows.append([str(k), str(v)])

        rows.append(["Validation accuracy", str(_safe_get(rad, "val_accuracy"))])
        rows.append(["Trained at", str(_safe_get(rad, "trained_at"))])

        tbl = Table(rows, colWidths=[180, 300])
        tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                                 ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f3f3f3")),
                                 ("VALIGN", (0, 0), (-1, -1), "MIDDLE") ]))
        story.append(tbl)
        story.append(Spacer(1, 12))

        interp = rad.get("interpretation") or report_data.get("interpretation") or report_data.get("radiology_interpretation")
        if interp:
            story.append(Paragraph("<b>Interpretation</b>", styles["Heading2"]))
            story.append(Spacer(1, 6))
            story.append(Paragraph(str(interp), styles["Normal"]))
            story.append(Spacer(1, 12))

        if radiology_image_bytes:
            try:
                pil = Image.open(io.BytesIO(radiology_image_bytes)).convert("RGB")
                max_width_px = 420
                w, h = pil.size
                if w > max_width_px:
                    ratio = max_width_px / w
                    pil = pil.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)
                tmpbuf = io.BytesIO()
                pil.save(tmpbuf, format="PNG")
                tmpbuf.seek(0)
                rl_img = RLImage(tmpbuf, width=pil.width, height=pil.height)
                story.append(Paragraph("<b>Radiology Image (preview)</b>", styles["Heading2"]))
                story.append(Spacer(1, 6))
                story.append(rl_img)
                story.append(Spacer(1, 12))
            except Exception as e:
                story.append(Paragraph(f"Failed to include radiology image: {e}", styles["Normal"]))
                story.append(Spacer(1, 12))
    else:
        story.append(Paragraph("<b>Prediction Summary</b>", styles["Heading2"]))
        story.append(Spacer(1, 6))

        summary_rows = [
            ["Disease", _safe_get(report_data, "disease_type")],
            ["Risk", _safe_get(report_data, "risk_label")],
            ["Risk Score", str(_safe_get(report_data, "risk_score"))],
        ]
        inp = report_data.get("input_values")
        if isinstance(inp, str):
            try: inp = json.loads(inp)
            except Exception: inp = None
        if isinstance(inp, dict):
            summary_rows.append(["Age", str(inp.get("age", "N/A"))])
            summary_rows.append(["Gender", str(inp.get("gender", "N/A"))])

        t = Table(summary_rows, colWidths=[120, 360])
        t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BOX", (0, 0), (-1, -1), 0.5, colors.grey)]))
        story.append(t)
        story.append(Spacer(1, 12))

        def add_list_section(title, items):
            story.append(Paragraph(f"<b>{title}</b>", styles["Heading2"]))
            story.append(Spacer(1, 4))
            if items:
                for it in items:
                    story.append(Paragraph(f"- {str(it)}", styles["Normal"]))
            else:
                story.append(Paragraph("No information provided.", styles["Normal"]))
            story.append(Spacer(1, 8))

        add_list_section("Possible Symptoms", report_data.get("symptoms") or [])
        add_list_section("Recommendations", report_data.get("recommendations") or [])
        add_list_section("Diet Plan", report_data.get("diet_plan") or [])
        add_list_section("Exercise Plan", report_data.get("exercise_plan") or [])
        add_list_section("Sleep Tips", report_data.get("sleep_tips") or [])
        add_list_section("Reminders", report_data.get("reminders") or [])

        story.append(Paragraph("<b>OCR Extracted Values</b>", styles["Heading2"]))
        story.append(Spacer(1, 6))

        normalized = {}
        if edited_ocr:
            for k, v in edited_ocr.items():
                normalized[k] = {"value": str(v), "confidence": None}
        else:
            ocr_from_report = report_data.get("extracted_values") or report_data.get("ocr_extracted") or {}
            if isinstance(ocr_from_report, dict):
                for k, v in ocr_from_report.items():
                    normalized[k] = {"value": str(v.get("value") if isinstance(v, dict) else v),
                                     "confidence": v.get("confidence") if isinstance(v, dict) else None}
            else:
                simple = report_data.get("extracted_values_simple") or {}
                for k, v in simple.items():
                    normalized[k] = {"value": str(v), "confidence": None}

        if not normalized:
            story.append(Paragraph("No OCR values found.", styles["Normal"]))
        else:
            rows = [["Test", "Value", "Confidence"]]
            for k, v in normalized.items():
                conf_disp = f"{v['confidence']*100:.1f}%" if v.get("confidence") else "N/A"
                rows.append([k, v["value"], conf_disp])
            tbl = Table(rows, colWidths=[160, 160, 160])
            tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                                     ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f3f3f3"))]))
            story.append(tbl)
        story.append(Spacer(1, 12))

        story.append(Paragraph("<b>Radiology Result</b>", styles["Heading2"]))
        story.append(Spacer(1, 6))

        rad = report_data.get("radiology_result") if isinstance(report_data.get("radiology_result"), dict) else None
        if not rad and rad_result_obj:
            rad = rad_result_obj

        if rad:
            rows = [
                ["Dataset", rad.get("dataset", "N/A")],
                ["Predicted Label", rad.get("predicted_label", "N/A")]
            ]
            probs = rad.get("probabilities") or {}
            if probs:
                rows.append(["-- Probabilities --", ""])
                try:
                    prob_items = sorted(probs.items(), key=lambda x: float(x[1]), reverse=True)
                except Exception:
                    prob_items = list(probs.items())
                for k, v in prob_items:
                    rows.append([str(k), str(v)])

            tbl = Table(rows, colWidths=[180, 300])
            tbl.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                                     ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f3f3f3"))]))
            story.append(tbl)
        else:
            story.append(Paragraph("No radiology result included.", styles["Normal"]))
        story.append(Spacer(1, 12))

        if radiology_image_bytes:
            try:
                pil = Image.open(io.BytesIO(radiology_image_bytes)).convert("RGB")
                max_width_px = 420
                w, h = pil.size
                if w > max_width_px:
                    ratio = max_width_px / w
                    pil = pil.resize((int(w * ratio), int(h * ratio)), Image.LANCZOS)
                tmpbuf = io.BytesIO()
                pil.save(tmpbuf, format="PNG")
                tmpbuf.seek(0)
                rl_img = RLImage(tmpbuf, width=pil.width, height=pil.height)
                story.append(Paragraph("<b>Radiology Image (preview)</b>", styles["Heading2"]))
                story.append(Spacer(1, 6))
                story.append(rl_img)
                story.append(Spacer(1, 12))
            except Exception as e:
                story.append(Paragraph(f"Failed to include radiology image: {e}", styles["Normal"]))
                story.append(Spacer(1, 12))

        story.append(Paragraph("<b>Doctor Chat Summary (last messages)</b>", styles["Heading2"]))
        story.append(Spacer(1, 6))
        msgs = chat_list or report_data.get("chat_summary") or report_data.get("messages") or []
        if msgs:
            for m in msgs[-10:]:
                story.append(Paragraph(f"<b>{m.get('from','user').capitalize()}:</b> {m.get('text','')}", styles["Normal"]))
                story.append(Spacer(1, 4))
        else:
            story.append(Paragraph("No chat messages provided.", styles["Normal"]))
        story.append(Spacer(1, 12))

        story.append(Paragraph("<b>Recommendations</b>", styles["Heading2"]))
        recs = report_data.get("recommendations") or report_data.get("diet_plan") or []
        if recs:
            for r in recs:
                story.append(Paragraph(f"- {str(r)}", styles["Normal"]))
        else:
            story.append(Paragraph("No recommendations provided.", styles["Normal"]))

    try:
        doc.build(story)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to build PDF: {e}")

    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/pdf",
                             headers={"Content-Disposition": "attachment; filename=health_report.pdf"})


# ============================================================
#                       END OF FILE
# ============================================================
