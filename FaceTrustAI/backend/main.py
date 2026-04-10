import io
import secrets
import time
import base64
import os

import numpy as np
from PIL import Image
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from services.face_recognition import FaceRecognitionService
from services.liveness_detection import LivenessDetectionService
from services.deepfake_detection import DeepfakeDetectionService
from services.emotion_analysis import EmotionAnalysisService
from services.risk_scoring import RiskScoringEngine
from services.user_storage import UserStorageService

# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------

app = FastAPI(title="FaceTrust AI API")

# Read allowed origins from environment; fall back to localhost for dev
_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:3000,http://localhost:3001,http://localhost:5173",
)
allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,   # ← no more wildcard in prod
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Services
# ---------------------------------------------------------------------------

face_service = FaceRecognitionService()
liveness_service = LivenessDetectionService()
deepfake_service = DeepfakeDetectionService()
emotion_service = EmotionAnalysisService()
risk_engine = RiskScoringEngine()
storage_service = UserStorageService()

# ---------------------------------------------------------------------------
# In-memory OTP store  { user_id: { "otp": str, "created_at": float } }
# NOTE: replace with Redis for multi-worker / production deployments
# ---------------------------------------------------------------------------

OTP_TTL_SECONDS = 300  # 5 minutes
otp_store: dict[str, dict] = {}

# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------

class OtpRequest(BaseModel):
    user_id: str

class OtpVerifyRequest(BaseModel):
    user_id: str
    otp: str

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def decode_image(image_data: str) -> np.ndarray:
    """Decode base64 image string to numpy array."""
    if "," in image_data:
        image_data = image_data.split(",")[1]
    image_bytes = base64.b64decode(image_data)
    image = Image.open(io.BytesIO(image_bytes))
    return np.array(image)


def generate_otp(user_id: str) -> str:
    """
    Generate a cryptographically secure 6-digit OTP, store it with a
    timestamp, and return it as a zero-padded string.

    In production: do NOT return this value to the caller — send it via
    SMS (Twilio) or email (SendGrid) instead.
    """
    # secrets.randbelow is cryptographically secure unlike random.randint
    otp = str(secrets.randbelow(900000) + 100000)
    otp_store[user_id] = {"otp": otp, "created_at": time.time()}
    # Keep the OTP out of production logs — only print in dev
    if os.getenv("APP_ENV", "development") == "development":
        print(f"[OTP-DEV] user='{user_id}' otp={otp}")
    return otp

# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.get("/")
def read_root():
    return {"message": "FaceTrust AI API", "status": "running"}


@app.get("/api/health")
def health_check():
    return {"status": "healthy"}


@app.post("/api/register-user")
async def register_user(
    user_id: str = Form(...),
    name: str = Form(...),
    image: UploadFile = File(...),
):
    """Register a new user with their face image."""
    if not user_id.strip() or not name.strip():
        raise HTTPException(status_code=400, detail="user_id and name are required")

    try:
        image_bytes = await image.read()
        image_np = np.array(Image.open(io.BytesIO(image_bytes)))

        success = storage_service.register_user(
            user_id=user_id.strip(), name=name.strip(), face_image=image_np
        )

        if success:
            return {"message": f"User {name} registered successfully", "user_id": user_id}

        raise HTTPException(status_code=400, detail="Registration failed — face may not be detectable")

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/verify-payment")
async def verify_payment(
    user_id: str = Form(...),
    amount: float = Form(...),
    image: UploadFile = File(...),
):
    """
    Verify a payment using face recognition.

    Decision outcomes:
    - APPROVED       → payment cleared
    - OTP_REQUIRED   → medium confidence; OTP dispatched out-of-band
    - BLOCKED        → low confidence; transaction denied
    """
    # Validate amount
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Amount must be positive")

    try:
        image_bytes = await image.read()
        image_np = np.array(Image.open(io.BytesIO(image_bytes)))

        user_data = storage_service.get_user(user_id)
        if not user_data:
            return {"decision": "BLOCKED", "message": "User not found", "risk_score": 0.0}

        face_match_score = face_service.verify_face(image_np, user_data["face_embedding"])
        liveness_score = liveness_service.detect_liveness(image_np)
        deepfake_confidence = deepfake_service.detect_deepfake(image_np)
        emotion_result = emotion_service.analyze_emotion(image_np)

        details = {
            "face_match": face_match_score,
            "liveness": liveness_score,
            "deepfake": deepfake_confidence,
            "emotion": emotion_result["dominant_emotion"],
            "emotion_stability": emotion_result["stability_score"],
        }

        # ── Composite risk score ──
        risk_score = risk_engine.calculate_risk_score(
            face_match_score=face_match_score,
            liveness_score=liveness_score,
            deepfake_confidence=deepfake_confidence,
            emotion_stability_score=emotion_result["stability_score"],
        )

        decision, message = risk_engine.make_decision(risk_score, amount)

        if decision == "OTP_REQUIRED":
            otp = generate_otp(user_id)
            # TODO (production): replace the line below with an SMS/email call
            # e.g. sms_service.send(user_data["phone"], otp)
            # Do NOT include `otp` in the response JSON in production.
            return {
                "decision": "OTP_REQUIRED",
                "message": "Face verified. Check your registered phone/email for the OTP.",
                "risk_score": risk_score,
                "details": details,
                # REMOVE this field before going live — dev convenience only:
                "_dev_otp": otp if os.getenv("APP_ENV", "development") == "development" else None,
            }

        return {"decision": decision, "message": message, "risk_score": risk_score, "details": details}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/send-otp")
def send_otp(body: OtpRequest):
    """
    Manually trigger OTP generation for a user.
    In production, the OTP is dispatched out-of-band (SMS/email).
    The OTP is NEVER returned in the response body in production.
    """
    otp = generate_otp(body.user_id)
    # TODO: call sms_service.send(...) / email_service.send(...) here
    response = {"message": "OTP sent successfully", "user_id": body.user_id}
    if os.getenv("APP_ENV", "development") == "development":
        response["_dev_otp"] = otp  # visible only in dev
    return response


@app.post("/api/verify-otp")
def verify_otp(body: OtpVerifyRequest):
    """
    Validate the OTP submitted by the user.
    Clears the OTP from the store on success to prevent reuse.
    Uses constant-time comparison to prevent timing attacks.
    """
    record = otp_store.get(body.user_id)

    if not record:
        return {"decision": "BLOCKED", "message": "No OTP found. Please request a new one."}

    # Check expiry
    if time.time() - record["created_at"] > OTP_TTL_SECONDS:
        del otp_store[body.user_id]
        return {"decision": "BLOCKED", "message": "OTP has expired. Please try again."}

    # secrets.compare_digest prevents timing-based OTP enumeration attacks
    if secrets.compare_digest(record["otp"], body.otp.strip()):
        del otp_store[body.user_id]  # one-time use
        return {"decision": "APPROVED", "message": "OTP verified. Payment approved successfully."}

    return {"decision": "BLOCKED", "message": "Invalid OTP. Please try again."}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)